"""Tests for host.py security guards and core helpers."""
import hashlib
import importlib.util
import io
import json
import struct
import sys
from pathlib import Path

import pytest

# Load host.py directly - it is not a package
_spec = importlib.util.spec_from_file_location('host', Path(__file__).parent / 'host.py')
assert _spec and _spec.loader
host = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(host)  # type: ignore[union-attr]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _fake_stdin(data: bytes):
    """Context manager that replaces sys.stdin.buffer with a BytesIO."""
    class _Fake:
        buffer = io.BytesIO(data)
    old = sys.stdin
    sys.stdin = _Fake()  # type: ignore[assignment]
    return old


# ---------------------------------------------------------------------------
# action_identify
# ---------------------------------------------------------------------------

class TestActionIdentify:
    def test_returns_ok_with_capabilities(self):
        r = host.action_identify({})
        assert r['status'] == 'ok'
        assert set(r['capabilities']) >= {'scan', 'sweep'}
        assert 'version' in r


# ---------------------------------------------------------------------------
# action_scan - URL validation (security guard added in this session)
# ---------------------------------------------------------------------------

class TestActionScanUrlValidation:
    _BASE = {
        'scan_priv': '1' * 64,
        'spend_pub': '02' + 'ab' * 32,
    }

    def _req(self, server: object) -> dict:
        return {**self._BASE, 'server': server}

    def test_rejects_file_url(self):
        r = host.action_scan(self._req('file:///etc/passwd'))
        assert r['status'] == 'error'
        assert 'https://' in r['error']

    def test_rejects_plain_http(self):
        r = host.action_scan(self._req('http://example.com'))
        assert r['status'] == 'error'
        assert 'https://' in r['error']

    def test_rejects_integer_server(self):
        r = host.action_scan(self._req(12345))
        assert r['status'] == 'error'

    def test_rejects_empty_string(self):
        r = host.action_scan(self._req(''))
        assert r['status'] == 'error'

    def test_rejects_javascript_url(self):
        r = host.action_scan(self._req('javascript:alert(1)'))
        assert r['status'] == 'error'

    def test_accepts_valid_https_url(self, monkeypatch):
        # A valid https:// URL passes the guard; it will fail later at network
        # level - not status:'error' from guard.
        # We only check the guard doesn't reject it prematurely.
        def no_network(server, path): raise RuntimeError('no network')
        monkeypatch.setattr(host, 'index_get', no_network)
        r = host.action_scan(self._req('https://index.example/api'))
        assert r['status'] == 'error' and 'no network' in r['error']


# ---------------------------------------------------------------------------
# recv() - size guard (security guard added in this session)
# ---------------------------------------------------------------------------

class TestRecvSizeGuard:
    def _with_stdin(self, data: bytes, fn):
        old = _fake_stdin(data)
        try:
            return fn()
        finally:
            sys.stdin = old  # type: ignore[assignment]

    def test_raises_on_oversized_message(self):
        oversized_len = (host._MAX_MSG + 1).to_bytes(4, 'little')
        with pytest.raises(ValueError, match='message too large'):
            self._with_stdin(oversized_len, host.recv)

    def test_raises_eof_on_short_header(self):
        with pytest.raises(EOFError):
            self._with_stdin(b'\x00\x00', host.recv)

    def test_parses_valid_message(self):
        payload = json.dumps({'action': 'identify'}).encode()
        data = struct.pack('<I', len(payload)) + payload
        result = self._with_stdin(data, host.recv)
        assert result == {'action': 'identify'}

    def test_accepts_message_at_exact_limit(self):
        # A message exactly at _MAX_MSG should not be rejected by the guard
        payload = b'x' * host._MAX_MSG
        # craft header only - we don't actually need to read the payload
        header = struct.pack('<I', host._MAX_MSG)
        full = header + payload
        result_bytes = io.BytesIO(full)

        class _Fake:
            buffer = result_bytes

        old = sys.stdin
        sys.stdin = _Fake()  # type: ignore[assignment]
        try:
            # json.JSONDecodeError expected - payload is not valid JSON
            with pytest.raises(json.JSONDecodeError):
                host.recv()
        finally:
            sys.stdin = old  # type: ignore[assignment]


# ---------------------------------------------------------------------------
# tagged_hash - BIP-340 domain separation
# ---------------------------------------------------------------------------

class TestTaggedHash:
    def test_deterministic(self):
        assert host.tagged_hash('t', b'd') == host.tagged_hash('t', b'd')

    def test_tag_separation(self):
        assert host.tagged_hash('tag1', b'data') != host.tagged_hash('tag2', b'data')

    def test_data_sensitivity(self):
        assert host.tagged_hash('t', b'a') != host.tagged_hash('t', b'b')

    def test_returns_32_bytes(self):
        assert len(host.tagged_hash('BIP0340/aux', b'\x00' * 32)) == 32


# ---------------------------------------------------------------------------
# decode_address - bad input rejection
# ---------------------------------------------------------------------------

class TestDecodeAddress:
    def test_rejects_garbage(self):
        with pytest.raises(ValueError):
            host.decode_address('notanaddress')

    def test_rejects_no_separator(self):
        with pytest.raises(ValueError):
            host.decode_address('abcdefgh')


# ---------------------------------------------------------------------------
# build_sweep_tx - dust guard
# ---------------------------------------------------------------------------

class TestBuildSweepTxDust:
    def test_raises_on_dust_output(self):
        # fee_rate=10, 1 input: estimate_fee(1,10) = (11+58+43)*10 = 1120
        # total=600 -> out_v = -520 < 546 -> dust
        utxos = [{
            'txid': 'ab' * 32,
            'vout': 0,
            'value': 600,
            'x_only_pubkey': 'cd' * 32,
        }]
        dest_spk = bytes.fromhex('0014' + '00' * 20)
        with pytest.raises(ValueError, match='[Dd]ust'):
            host.build_sweep_tx(utxos, dest_spk, fee_rate=10, scalars=[1])


# ---------------------------------------------------------------------------
# E - Frigate removal
# ---------------------------------------------------------------------------

class TestFrigateRemoved:
    def test_scan_frigate_not_in_actions(self):
        assert 'scan_frigate' not in host.ACTIONS

    def test_action_scan_frigate_not_defined(self):
        assert not hasattr(host, 'action_scan_frigate')


# ---------------------------------------------------------------------------
# Network isolation: scan_priv and spend_priv must never appear in URLs
# ---------------------------------------------------------------------------

# Sentinel values chosen to be unique 64-hex strings unlikely to appear anywhere else
_SCAN_PRIV  = 'aa' * 32  # 64 hex chars
_SPEND_PUB  = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798'


class _FakeResponse:
    def __init__(self, data: bytes):
        self._data = data
    def read(self) -> bytes:
        return self._data
    def __enter__(self): return self
    def __exit__(self, *a): pass


def _make_urlopen_capture(responses: dict):
    """Return (calls_list, mock_urlopen) that records URLs and returns canned responses."""
    calls = []

    def _urlopen(req, timeout=None):
        url = req.full_url if hasattr(req, 'full_url') else str(req)
        calls.append(url)
        for pattern, body in responses.items():
            if pattern in url:
                return _FakeResponse(body)
        return _FakeResponse(b'[]')

    return calls, _urlopen


def _assert_no_key_in_calls(calls, secret_hex, label):
    for url in calls:
        assert secret_hex.lower() not in url.lower(), (
            '{} found in network URL: {}'.format(label, url)
        )


class TestNetworkDoesNotExposeKeys:
    """Each remaining SP action must keep scan_priv local - never in a network URL."""

    def test_scan_priv_absent_from_index_server_urls(self, monkeypatch):
        calls, mock_urlopen = _make_urlopen_capture({
            'block-height': b'{"block_height": 800001}',
            'tweaks/': b'["0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"]',
            'filter/': b'{"block_hash": "' + b'00' * 32 + b'", "data": "00"}',
        })
        monkeypatch.setattr(host.urllib.request, 'urlopen', mock_urlopen)

        result = host.action_scan({
            'scan_priv': _SCAN_PRIV,
            'spend_pub': _SPEND_PUB,
            'server': 'https://test.sp-index.example/api',
            'birthday_height': 800000,
            'tip_height': 800001,
        })
        assert result.get('status') == 'ok'
        assert len(calls) == 5, 'Newest block, then tweaks and filter of two blocks'
        _assert_no_key_in_calls(calls, _SCAN_PRIV, 'scan_priv')

    def test_scan_priv_absent_from_esplora_urls(self, monkeypatch):
        import json as _json
        fake_hash = 'ef' * 32
        # Pass tip_height=1 to skip the chain-tip fetch; birthday=1, tip=1 -> 1 block
        calls, mock_urlopen = _make_urlopen_capture({
            'block-height/1': fake_hash.encode(),
            'api/block/' + fake_hash: _json.dumps({'tx_count': 0}).encode(),
        })
        monkeypatch.setattr(host.urllib.request, 'urlopen', mock_urlopen)

        result = host.action_scan_esplora({
            'scan_priv': _SCAN_PRIV,
            'spend_pub': _SPEND_PUB,
            'birthday_height': 1,
            'tip_height': 1,
            'explorer': 'https://test.esplora.example',
        })
        assert result.get('status') == 'ok'
        assert len(calls) > 0
        _assert_no_key_in_calls(calls, _SCAN_PRIV, 'scan_priv')

    def test_scan_priv_absent_from_scan_tx_urls(self, monkeypatch):
        import json as _json
        fake_txid = '11' * 32
        minimal_tx = {
            'txid': fake_txid,
            'vin': [{
                'txid': '00' * 32, 'vout': 0,
                'prevout': {'scriptpubkey': '0014' + '00' * 20},
                'witness': ['01' * 71, '02' + '00' * 32],
            }],
            'vout': [{'scriptpubkey': '0014' + '00' * 20, 'value': 1000}],
            'status': {'block_height': 800000},
        }
        calls, mock_urlopen = _make_urlopen_capture({
            fake_txid: _json.dumps(minimal_tx).encode(),
        })
        monkeypatch.setattr(host.urllib.request, 'urlopen', mock_urlopen)

        result = host.action_scan_tx({
            'scan_priv': _SCAN_PRIV,
            'spend_pub': _SPEND_PUB,
            'txid': fake_txid,
        })
        # May return ok or error; either way scan_priv must not appear in any network URL
        assert len(calls) > 0
        _assert_no_key_in_calls(calls, _SCAN_PRIV, 'scan_priv')


# ---------------------------------------------------------------------------
# Signing and finding, checked with the test vectors of the BIPs
# ---------------------------------------------------------------------------

# bip-0341/wallet-test-vectors.json, the input signed with SIGHASH_DEFAULT
BIP341_INPUTS = [
    {'txid': '9c4e333b5f116359b5f5578fe4a74c6f58b3bab9d28149a583da86f6bf0ce27d', 'vout': 1, 'sequence': 0,
     'value': 420000000, 'scriptpubkey': '512053a1f6e454df1aa2776a2814a721372d6258050de330b3c6d10ee8f4e0dda343'},
    {'txid': '99ddaf6d9b75447d5127e17312f6def68acba2d4f464d0e2ac93137bb5cab7d7', 'vout': 0, 'sequence': 4294967295,
     'value': 462000000, 'scriptpubkey': '5120147c9c57132f6e7ecddba9800bb0c4449251c92a1e60371ee77557b6620f3ea3'},
    {'txid': '4218a419542757d960174457dc82e06b3613ac8ed2c528926833433883f5e1f8', 'vout': 0, 'sequence': 4294967295,
     'value': 294000000, 'scriptpubkey': '76a914751e76e8199196d454941c45d1b3a323f1433bd688ac'},
    {'txid': '3b8504d63a84a0fd1043e7ec832adaeeb7382a6d3ca762b10cb363aa809168f0', 'vout': 1, 'sequence': 4294967294,
     'value': 504000000, 'scriptpubkey': '5120e4d810fd50586274face62b8a807eb9719cef49c04177cc6b76a9a4251d5450e'},
    {'txid': '6cbae03912ee525a3cfd5b5ea264921d46b7bbaf02020feed2ccd8f6bd0252aa', 'vout': 0, 'sequence': 4294967294,
     'value': 630000000, 'scriptpubkey': '512091b64d5324723a985170e4dc5a0f84c041804f2cd12660fa5dec09fc21783605'},
    {'txid': '50d0ac326d44a3a29358214139fecb8a7129aa2f2dbeb28e96aa6fc6bd496195', 'vout': 0, 'sequence': 0,
     'value': 378000000, 'scriptpubkey': '00147dd65592d0ab2fe0d0257d571abf032cd9db93dc'},
    {'txid': '944c5f5d1dbb1b5348f8223bbab763ed0cdae4a3a270cb329cc0883b77b964e6', 'vout': 1, 'sequence': 0,
     'value': 672000000, 'scriptpubkey': '512075169f4001aa68f15bbed28b218df1d0a62cbbcf1188c6665110c293c907b831'},
    {'txid': 'bfead4dfeaf74ea732a677b64b697bbb9656e24a92a3e61976e69d6c8e6baae9', 'vout': 0, 'sequence': 4294967295,
     'value': 546000000, 'scriptpubkey': '5120712447206d7a5238acc7ff53fbe94a3b64539ad291c7cdbc490b7577e4b17df5'},
    {'txid': 'f12ab8a18a051d836804111c0b726796a9b566c425d14c4690c03d266aeb78a7', 'vout': 1, 'sequence': 4294967295,
     'value': 588000000, 'scriptpubkey': '512077e30a5522dd9f894c3f8b8bd4c4b2cf82ca7da8a3ea6a239655c39c050ab220'},
]
BIP341_OUTPUTS = [
    {'value': 1000000000, 'scriptpubkey': '76a91406afd46bcdfd22ef94ac122aa11f241244a37ecc88ac'},
    {'value': 3410000000, 'scriptpubkey': 'ac9a87f5594be208f8532db38cff670c450ed2fea8fcdefcc9a663f78bab962b'},
]


class TestSighash:
    def test_matches_the_bip341_vector(self):
        got = host.bip341_sighash(2, 500000000, BIP341_INPUTS, BIP341_OUTPUTS, 4)
        assert got.hex() == '4f900a0bae3f1446fd48490c2958b5a023228f01661cda3496a11da502a7f7ef'


class TestFindInTransaction:
    """Builds a payment as a sender does (BIP-352), then looks for it."""

    def _pay(self, kinds):
        scan, spend = 0x1111, 0x2222
        spend_pub = host.point_to_bytes(host.point_mul(spend, host.G))
        total, vin = 0, []
        for n, kind in enumerate(kinds, start=1):
            key = 0xabc0 + n
            point = host.point_mul(key, host.G)
            if kind == 'taproot' and point[1] & 1:
                key, point = host.N - key, (point[0], host.P - point[1])
            pub = host.point_to_bytes(point).hex()
            total += 0 if kind == 'other' else key
            # the last input has the smallest outpoint
            entry = {'txid': f'{99 - n:02x}' * 32, 'vout': n}
            entry.update({
                'segwit':  {'prevout': {'scriptpubkey_type': 'v0_p2wpkh'}, 'witness': ['30', pub]},
                'taproot': {'prevout': {'scriptpubkey_type': 'v1_p2tr', 'scriptpubkey': '5120' + pub[2:]}, 'witness': ['00' * 64]},
                'legacy':  {'prevout': {'scriptpubkey_type': 'p2pkh'}, 'scriptsig': '47' + '30' * 71 + '21' + pub},
                'other':   {'prevout': {'scriptpubkey_type': 'v0_p2wsh'}, 'witness': ['', '', '']},
            }[kind])
            vin.append(entry)
        total %= host.N
        lowest = min(bytes.fromhex(i['txid'])[::-1] + i['vout'].to_bytes(4, 'little') for i in vin)
        sum_pub = host.point_to_bytes(host.point_mul(total, host.G))
        input_hash = int.from_bytes(host.tagged_hash('BIP0352/Inputs', lowest + sum_pub), 'big')
        shared = host.point_to_bytes(host.point_mul(input_hash * total % host.N, host.point_mul(scan, host.G)))
        out = host.sp_output_pubkey(shared, spend_pub, 0)[1:].hex()
        tx = {'txid': 'aa' * 32, 'vin': vin, 'vout': [{'scriptpubkey': '5120' + out, 'value': 5000}], 'status': {}}
        return host.check_sp_in_tx(tx, scan, spend_pub), out, spend

    @pytest.mark.parametrize('kinds', [
        ['segwit'], ['taproot'], ['legacy'], ['segwit', 'legacy'], ['taproot', 'segwit', 'other'],
    ])
    def test_finds_it_and_has_its_key(self, kinds):
        found, out, spend = self._pay(kinds)
        assert [f['x_only_pubkey'] for f in found] == [out]
        key = host.sp_spend_scalar(spend, bytes.fromhex(found[0]['shared_secret']), found[0]['k'])
        assert host.point_mul(key, host.G)[0] == int(out, 16)

    def test_no_usable_input(self):
        assert host.eligible_pubkeys([{'prevout': {'scriptpubkey_type': 'v0_p2wsh'}, 'witness': ['', '', '']}]) == []


class TestEsploraDoesNotHideGaps:
    def test_an_unread_page_is_an_error(self, monkeypatch):
        def fetch(url):
            if url.endswith('/txs'): raise RuntimeError('Fetch failed: 429')
            return {'tx_count': 1}
        monkeypatch.setattr(host, '_fetch_json', fetch)
        monkeypatch.setattr(host, '_fetch_text', lambda url: 'ab' * 32)
        monkeypatch.setattr(host.time, 'sleep', lambda s: None)
        res = host.action_scan_esplora({'scan_priv': '11', 'spend_pub': '02' + '79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
                                        'birthday_height': 5, 'tip_height': 5})
        assert res['status'] == 'error' and 'could not be read' in res['error']


# ---------------------------------------------------------------------------
# The index server: a real signet block (295125) with one payment to the keys 01.. and 02..
# ---------------------------------------------------------------------------

BLOCK = {
    'tweaks': [
        '03c831f8afad6c819c9bf04528a2e308f6ebee5e2a51d0168e73d9c74bff94fb68',
        '035991fb9d25be112cad28e562a70e5a4c27f56fd7abdeab4eace2059368efa416',
        '022d383831d3f689d94e44b906801d6fea6f98bf8d17e7ef0b49ec5515dd105702',
        '035bd0e67734121fcb64c8f6c377c69fa2ca80403cd4efd3d8a55579086ace31c8',
        '030b5ab98a026781783130d6324e112abba9e2ac77a4a6914da8d62aa7b26501bd',
        '0390554e8aa0154cc528048ff44a593bf0b884a3bde14c8befe8ac37d61d51544f'
    ],
    'filter': {
        'block_hash': '00000012c5a8005cd56f2cb97334b038fc6dc442c1c1682ba9065e4402b3eaa0',
        'data': '2cfccb895fbe23d9e56735f5ff1a3d071c58fec61a9179fd3cc80de0227f8f6a180000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000007ba5bcf5c871b322de7db73d3fda0fd827f34e19839ccd264a478d7c',
    },
    'utxos': [{
        'txid': '93a9b81f81244f8e6be29d8d6b0a9dbe6d6de6d2d4b018001ebf855bc870be88',
        'vout': 0, 'value': 10000, 'spent': False,
        'scriptpubkey': '5120dbd93fdd869e3522405749a594c2e3f4833ac98d0f4e70da6e7294f6623258c3',
    }],
}


class TestIndexScan:
    def _scan(self, monkeypatch, block, tip=295125, newest=295125, **more):
        asked = []
        def get(server, path):
            asked.append(path)
            if path == 'block-height': return {'block_height': newest}
            return block[path.split('/')[0].replace('tweak-index', 'tweaks')]
        monkeypatch.setattr(host, 'index_get', get)
        monkeypatch.setattr(host, 'TAPROOT_HEIGHT', 0)
        spend_pub = host.point_to_bytes(host.point_mul(int('02' * 32, 16), host.G)).hex()
        res = host.action_scan({'scan_priv': '01' * 32, 'spend_pub': spend_pub, 'server': 'https://index.example',
                                'birthday_height': 295124, 'tip_height': tip, **more})
        return res, asked

    def test_finds_the_payment(self, monkeypatch):
        res, _ = self._scan(monkeypatch, BLOCK)
        assert res['status'] == 'ok'
        found = res['utxos'][0]
        assert (found['txid'], found['vout'], found['value']) == (BLOCK['utxos'][0]['txid'], 0, 10000)
        key = host.sp_spend_scalar(int('02' * 32, 16), bytes.fromhex(found['shared_secret']), found['k'])
        assert host.point_mul(key, host.G)[0] == int(found['x_only_pubkey'], 16)

    def test_leaves_out_what_was_already_moved(self, monkeypatch):
        moved = {**BLOCK, 'utxos': [{**BLOCK['utxos'][0], 'spent': True}]}
        assert self._scan(monkeypatch, moved)[0] == {'status': 'ok', 'utxos': [], 'tip': 295125}

    def test_shows_what_was_moved_when_asked(self, monkeypatch):
        output = {k: v for k, v in BLOCK['utxos'][0].items() if k != 'spent'}
        monkeypatch.setattr(host, 'fetch_block', lambda explorer, block_hash: b'')
        monkeypatch.setattr(host, 'taproot_outputs', lambda raw, block_hash: [output])
        # the index server no longer lists the output of a transaction that is wholly spent
        res, asked = self._scan(monkeypatch, {**BLOCK, 'utxos': []}, include_moved=True)
        assert res['utxos'][0]['spent'] is True and res['utxos'][0]['value'] == 10000
        assert not [p for p in asked if p.startswith('tweaks/')]     # that list has only unspent ones
        res, _ = self._scan(monkeypatch, BLOCK, include_moved=True)
        assert 'spent' not in res['utxos'][0]

    def test_reads_the_outputs_of_a_whole_block(self):
        spk = '5120' + 'ab' * 32
        ins  = '01' + '00' * 36 + '00' + 'ffffffff'
        outs = '02' + '1027000000000000' + '160014' + 'cd' * 20 + 'e803000000000000' + '22' + spk
        old, new = '01000000' + ins + outs + '00000000', '01000000' + '0001' + ins + outs + '0102beef' + '00000000'
        raw = bytes(80) + bytes.fromhex('02' + old + new)
        name = hashlib.sha256(hashlib.sha256(bytes(80)).digest()).digest()[::-1].hex()
        txid = hashlib.sha256(hashlib.sha256(bytes.fromhex(old)).digest()).digest()[::-1].hex()
        assert host.taproot_outputs(raw, name) == [{'txid': txid, 'vout': 1, 'value': 1000, 'scriptpubkey': spk}] * 2
        for bad, h in ((raw[:-1], name), (raw + b'0', name), (raw, '00' * 32)):
            with pytest.raises(ValueError): host.taproot_outputs(bad, h)

    def test_asks_for_outputs_only_when_the_filter_matches(self, monkeypatch):
        other = {**BLOCK, 'tweaks': ['0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798']}
        res, asked = self._scan(monkeypatch, other)
        assert res['utxos'] == [] and not [p for p in asked if p.startswith('utxos')]

    def test_says_so_when_the_index_is_behind(self, monkeypatch):
        res, _ = self._scan(monkeypatch, BLOCK, tip=295130)
        assert res['status'] == 'error' and '295125' in res['error']

    def test_waits_for_no_more_than_a_few_new_blocks(self, monkeypatch):
        res, asked = self._scan(monkeypatch, BLOCK, tip=295127)
        assert res['tip'] == 295125 and not [p for p in asked if '295126' in p]

    def test_the_filter_holds_the_blocks_output(self):
        x = bytes.fromhex(BLOCK['utxos'][0]['scriptpubkey'][4:])
        assert host.filter_may_hold(BLOCK['filter']['data'], BLOCK['filter']['block_hash'], [x])
        assert not host.filter_may_hold(BLOCK['filter']['data'], BLOCK['filter']['block_hash'], [bytes(32)])
