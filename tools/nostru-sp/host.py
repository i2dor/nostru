#!/usr/bin/env python3
"""
Nostru Silent Payments native host.
Protocol: Chrome native messaging (4-byte LE length prefix).
Deps    : zero external packages; pure Python 3.9+ stdlib only.
"""
from __future__ import annotations
import sys, json, struct, hashlib, os, time, urllib.request, urllib.error
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from typing import Any, Optional

# ── secp256k1 ──────────────────────────────────────────────────────────────

P  = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F
N  = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141
Gx = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798
Gy = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8

# A point is either a (x, y) tuple or None (point at infinity)
Point = Optional[tuple[int, int]]
INF: Point = None


def _inv(x: int) -> int:
    return pow(x, -1, P)


def point_add(p1: Point, p2: Point) -> Point:
    if p1 is None: return p2
    if p2 is None: return p1
    x1, y1 = p1; x2, y2 = p2
    if x1 == x2:
        if y1 != y2: return INF
        lam = 3 * x1 * x1 * _inv(2 * y1) % P
    else:
        lam = (y2 - y1) * _inv(x2 - x1) % P
    x3 = (lam * lam - x1 - x2) % P
    return (x3, (lam * (x1 - x3) - y1) % P)


# Jacobian coordinates (x = X/Z^2, y = Y/Z^3) need one inversion per multiplication instead of hundreds
def _jac_double(X: int, Y: int, Z: int) -> tuple[int, int, int]:
    A = X * X % P; B = Y * Y % P; C = B * B % P
    D = 2 * ((X + B) * (X + B) - A - C) % P
    E = 3 * A
    X3 = (E * E - 2 * D) % P
    return X3, (E * (D - X3) - 8 * C) % P, 2 * Y * Z % P


def _jac_add_affine(X: int, Y: int, Z: int, x: int, y: int) -> tuple[int, int, int]:
    if not Z: return x, y, 1
    ZZ = Z * Z % P
    H = (x * ZZ - X) % P
    R = (y * ZZ * Z - Y) % P
    if not H: return _jac_double(X, Y, Z) if not R else (1, 1, 0)
    HH = H * H % P; HHH = H * HH % P; V = X * HH % P
    X3 = (R * R - HHH - 2 * V) % P
    return X3, (R * (V - X3) - Y * HHH) % P, Z * H % P


def _to_affine(X: int, Y: int, Z: int) -> Point:
    if not Z: return INF
    zi = _inv(Z); zi2 = zi * zi % P
    return (X * zi2 % P, Y * zi2 * zi % P)


_G_TABLE: list[list[tuple[int, int]]] = []   # j * 16^i * G, made at the first use


def _mul_g(k: int) -> Point:
    if not _G_TABLE:
        base: Point = G
        for _ in range(64):
            row: list[Any] = []
            pt: Point = INF
            for _ in range(15):
                pt = point_add(pt, base)
                row.append(pt)
            _G_TABLE.append(row)
            base = point_add(pt, base)
    acc = (1, 1, 0)
    for row in _G_TABLE:
        if k & 15: acc = _jac_add_affine(*acc, *row[(k & 15) - 1])
        k >>= 4
    return _to_affine(*acc)


def point_mul(k: int, p: Point) -> Point:
    k %= N
    if p is None or not k: return INF
    if p == G: return _mul_g(k)
    acc = (1, 1, 0)
    for bit in bin(k)[2:]:
        acc = _jac_double(*acc)
        if bit == '1': acc = _jac_add_affine(*acc, *p)
    return _to_affine(*acc)


G = (Gx, Gy)


def point_from_bytes(b: bytes):
    if len(b) != 33:
        raise ValueError("expected 33-byte compressed point")
    x = int.from_bytes(b[1:], 'big')
    y2 = (pow(x, 3, P) + 7) % P
    y  = pow(y2, (P + 1) // 4, P)
    if y * y % P != y2: raise ValueError("not a point on the curve")
    if (y & 1) != (b[0] & 1): y = P - y
    return (x, y)


def point_to_bytes(pt: tuple[int, int]) -> bytes:
    x, y = pt
    return bytes([0x02 | (y & 1)]) + x.to_bytes(32, 'big')


# ── Tagged hash (BIP-340) ──────────────────────────────────────────────────

def tagged_hash(tag: str, data: bytes) -> bytes:
    h = hashlib.sha256(tag.encode()).digest()
    return hashlib.sha256(h + h + data).digest()


# ── BIP-340 Schnorr signing ────────────────────────────────────────────────

def schnorr_sign(msg: bytes, d: int) -> bytes:
    P_pt = point_mul(d, G)
    if P_pt is None: raise ValueError("invalid private key")
    Px, Py = P_pt
    a = d if not (Py & 1) else N - d            # normalise to even-Y point
    t = (a ^ int.from_bytes(tagged_hash('BIP0340/aux', os.urandom(32)), 'big')).to_bytes(32, 'big')
    rand = tagged_hash('BIP0340/nonce', t + Px.to_bytes(32, 'big') + msg)
    k0 = int.from_bytes(rand, 'big') % N
    if k0 == 0: raise ValueError("zero nonce")
    R = point_mul(k0, G)
    if R is None: raise ValueError("zero R point")
    Rx, Ry = R
    k = k0 if not (Ry & 1) else N - k0
    e = int.from_bytes(tagged_hash('BIP0340/challenge',
                                    Rx.to_bytes(32, 'big') + Px.to_bytes(32, 'big') + msg), 'big') % N
    s = (k + e * a) % N
    return Rx.to_bytes(32, 'big') + s.to_bytes(32, 'big')


# ── Segwit address decode (bech32 / bech32m) ──────────────────────────────

_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]


def _polymod(values: list[int]) -> int:
    chk = 1
    for v in values:
        b = chk >> 25
        chk = (chk & 0x1ffffff) << 5 ^ v
        for i in range(5): chk ^= _GEN[i] if (b >> i) & 1 else 0
    return chk


def _hrp_expand(hrp: str) -> list[int]:
    return [ord(c) >> 5 for c in hrp] + [0] + [ord(c) & 31 for c in hrp]


def decode_address(addr: str) -> tuple[int, bytes]:
    """Return (witness_version, witness_program). Raises ValueError on bad input."""
    addr = addr.lower()
    pos = addr.rfind('1')
    if pos < 1: raise ValueError("no bech32 separator")
    hrp = addr[:pos]
    try:
        data = [_CHARSET.index(c) for c in addr[pos + 1:]]
    except ValueError:
        raise ValueError("invalid character in address")
    if len(data) < 8: raise ValueError("address too short")
    ver = data[0]
    const = 1 if ver == 0 else 0x2bc830a3
    if _polymod(_hrp_expand(hrp) + data) != const:
        raise ValueError("bad checksum")
    acc = bits = 0
    prog: list[int] = []
    for v in data[1:-6]:
        acc = (acc << 5) | v
        bits += 5
        while bits >= 8:
            bits -= 8
            prog.append((acc >> bits) & 0xff)
    return ver, bytes(prog)


def spk_from_address(addr: str) -> bytes:
    if not addr.strip().lower().startswith('bc1'):
        raise ValueError('use an address that starts with bc1')
    addr = addr.strip()
    ver, prog = decode_address(addr)
    op = 0x00 if ver == 0 else 0x50 + ver
    return bytes([op, len(prog)]) + prog


# ── Bitcoin primitives ─────────────────────────────────────────────────────

def varint(n: int) -> bytes:
    if n < 0xfd: return bytes([n])
    if n <= 0xffff: return b'\xfd' + n.to_bytes(2, 'little')
    if n <= 0xffffffff: return b'\xfe' + n.to_bytes(4, 'little')
    return b'\xff' + n.to_bytes(8, 'little')


def le32(n: int) -> bytes: return n.to_bytes(4, 'little')
def le64(n: int) -> bytes: return n.to_bytes(8, 'little')


# ── BIP-341 sighash (key path, SIGHASH_DEFAULT) ───────────────────────────

def bip341_sighash(version: int, locktime: int, inputs: list[dict[str, Any]],
                   outputs: list[dict[str, Any]], in_idx: int) -> bytes:
    sha = hashlib.sha256

    def h(*parts: bytes) -> bytes:
        return sha(b''.join(parts)).digest()

    prevouts  = h(*[bytes.fromhex(i['txid'])[::-1] + le32(i['vout']) for i in inputs])
    amounts   = h(*[le64(i['value']) for i in inputs])
    spks_data = b''.join(varint(len(bytes.fromhex(i['scriptpubkey']))) + bytes.fromhex(i['scriptpubkey']) for i in inputs)
    spks_hash = h(spks_data)
    seqs      = h(*[le32(i.get('sequence', 0xffffffff)) for i in inputs])
    outs_data = b''.join(le64(o['value']) + varint(len(bytes.fromhex(o['scriptpubkey']))) + bytes.fromhex(o['scriptpubkey']) for o in outputs)
    outs_hash = h(outs_data)

    preimage = (
        b'\x00'              # epoch
        + b'\x00'            # hash_type SIGHASH_DEFAULT
        + le32(version)
        + le32(locktime)
        + prevouts
        + amounts
        + spks_hash
        + seqs
        + outs_hash
        + b'\x00'            # spend_type: key path, no annex
        + le32(in_idx)       # the input itself is written out only with ANYONECANPAY
    )
    return tagged_hash('TapSighash', preimage)


# ── BIP-352 scanning helpers ───────────────────────────────────────────────

def sp_shared_secret(b_scan: int, tweak_hex: str) -> bytes:
    """ECDH: b_scan * TWEAK_POINT -> 33-byte compressed point bytes."""
    pt = point_from_bytes(bytes.fromhex(tweak_hex))
    result = point_mul(b_scan, pt)
    if result is None: raise ValueError("degenerate ECDH point")
    return point_to_bytes(result)


def sp_output_pubkey(shared: bytes, B_spend_bytes: bytes, k: int) -> bytes:
    t_k = int.from_bytes(tagged_hash('BIP0352/SharedSecret',
                                      shared + k.to_bytes(4, 'big')), 'big') % N
    P_k = point_add(point_from_bytes(B_spend_bytes), point_mul(t_k, G))
    if P_k is None: raise ValueError("degenerate output point")
    return point_to_bytes(P_k)


def sp_spend_scalar(b_spend: int, shared: bytes, k: int) -> int:
    t_k = int.from_bytes(tagged_hash('BIP0352/SharedSecret',
                                      shared + k.to_bytes(4, 'big')), 'big') % N
    return (b_spend + t_k) % N


# ── Index server (BlindBit oracle v1 API) ──────────────────────────────────
# For each block: the tweaks of its transactions, a filter of its new taproot outputs (BIP-158),
# and, only when the filter says that a payment may be there, the outputs themselves.

DEFAULT_INDEX    = 'https://silentpayments.dev/blindbit/mainnet'
TAPROOT_HEIGHT   = 709632
SMALLEST_PAYMENT = 600     # sats; the index leaves out transactions with nothing larger
_INDEX_WORKERS   = 12
_MASK = (1 << 64) - 1


def index_get(server: str, path: str) -> Any:
    req = urllib.request.Request(f"{server.rstrip('/')}/{path}", headers={
        'Accept': 'application/json', 'User-Agent': 'nostru-sp/1.1'})
    error: Exception = RuntimeError('no answer')
    for wait in (1, 3, 0):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            error = e
            if e.code in (400, 404): break
        except (OSError, ValueError) as e:
            error = e
        time.sleep(wait)
    raise RuntimeError(f'Index server: {error} ({path})')


def siphash24(k0: int, k1: int, data: bytes) -> int:
    v0, v1 = k0 ^ 0x736f6d6570736575, k1 ^ 0x646f72616e646f6d
    v2, v3 = k0 ^ 0x6c7967656e657261, k1 ^ 0x7465646279746573
    tail = len(data) & 7
    end = len(data) - tail
    words = [int.from_bytes(data[i:i + 8], 'little') for i in range(0, end, 8)]
    words.append(int.from_bytes(data[end:], 'little') | (len(data) & 0xff) << 56)
    for m in words + [None]:
        if m is None: v2 ^= 0xff
        else: v3 ^= m
        for _ in range(4 if m is None else 2):
            v0 = (v0 + v1) & _MASK; v1 = (v1 << 13 | v1 >> 51) & _MASK; v1 ^= v0; v0 = (v0 << 32 | v0 >> 32) & _MASK
            v2 = (v2 + v3) & _MASK; v3 = (v3 << 16 | v3 >> 48) & _MASK; v3 ^= v2
            v0 = (v0 + v3) & _MASK; v3 = (v3 << 21 | v3 >> 43) & _MASK; v3 ^= v0
            v2 = (v2 + v1) & _MASK; v1 = (v1 << 17 | v1 >> 47) & _MASK; v1 ^= v2; v2 = (v2 << 32 | v2 >> 32) & _MASK
        if m is not None: v0 ^= m
    return v0 ^ v1 ^ v2 ^ v3


def filter_may_hold(filter_hex: str, block_hash: str, items: list[bytes]) -> bool:
    """BIP-158 Golomb-coded set, P = 19 and M = 784931. Never misses one; may be wrong once in 784931 times."""
    data = bytes.fromhex(filter_hex)
    size = {0xfd: 2, 0xfe: 4, 0xff: 8}.get(data[0], 0) if data else 0
    count = int.from_bytes(data[1:1 + size], 'little') if size else (data[0] if data else 0)
    if not count or not items: return False
    key = bytes.fromhex(block_hash)[::-1]
    k0, k1 = int.from_bytes(key[:8], 'little'), int.from_bytes(key[8:16], 'little')
    wanted = {siphash24(k0, k1, i) * count * 784931 >> 64 for i in items}
    bits = bin(int.from_bytes(b'\x01' + data[1 + size:], 'big'))[3:]
    value = pos = 0
    for _ in range(count):
        stop = bits.index('0', pos)
        value += (stop - pos << 19) + int(bits[stop + 1:stop + 20], 2)
        pos = stop + 20
        if value in wanted: return True
    return False


def block_matches(tweaks: list[str], filt: dict[str, Any], b_scan: int, B_spend_b: bytes) -> list[str]:
    """The shared secrets of a block whose first output the filter may hold; one false hit brings them all."""
    secrets, keys = [], []
    for tweak in tweaks:
        shared = sp_shared_secret(b_scan, tweak)
        secrets.append(shared.hex())
        keys.append(sp_output_pubkey(shared, B_spend_b, 0)[1:])
    return secrets if filter_may_hold(filt['data'], filt['block_hash'], keys) else []


def match_outputs(utxos: list[dict[str, Any]], secrets: list[str], B_spend_b: bytes, height: int,
                  include_moved: bool = False) -> list[dict[str, Any]]:
    by_key = {u['scriptpubkey'][4:]: u for u in utxos}
    found: list[dict[str, Any]] = []
    for secret in secrets:
        k = 0
        while True:
            x = sp_output_pubkey(bytes.fromhex(secret), B_spend_b, k)[1:].hex()
            u = by_key.get(x)
            if u is None: break
            spent = bool(u.get('spent'))
            if include_moved or not spent:
                found.append({'txid': u['txid'], 'vout': u['vout'], 'value': u['value'], 'x_only_pubkey': x,
                              'k': k, 'block_height': height, 'shared_secret': secret,
                              **({'spent': True} if spent else {})})
            k += 1
    return found


def taproot_outputs(raw: bytes, block_hash: str) -> list[dict[str, Any]]:
    """The taproot outputs of a whole block, in the form that the index server uses."""
    if hashlib.sha256(hashlib.sha256(raw[:80]).digest()).digest()[::-1].hex() != block_hash:
        raise ValueError('another block')
    pos = 80

    def take(n: int) -> bytes:
        nonlocal pos
        pos += n
        if pos > len(raw): raise ValueError('the block is cut short')
        return raw[pos - n:pos]

    def number() -> int:
        first = take(1)[0]
        return first if first < 0xfd else int.from_bytes(take({0xfd: 2, 0xfe: 4, 0xff: 8}[first]), 'little')

    out: list[dict[str, Any]] = []
    for _ in range(number()):
        version = take(4)
        segwit = raw[pos] == 0
        if segwit: take(2)
        start = pos
        inputs = number()
        for _ in range(inputs): take(36); take(number()); take(4)
        keys = []
        for vout in range(number()):
            value = int.from_bytes(take(8), 'little')
            spk = take(number())
            if len(spk) == 34 and spk[:2] == b'\x51\x20':
                keys.append((vout, value, spk.hex()))
        body = raw[start:pos]
        if segwit:
            for _ in range(inputs):
                for _ in range(number()): take(number())
        locktime = take(4)
        if keys:
            txid = hashlib.sha256(hashlib.sha256(version + body + locktime).digest()).digest()[::-1].hex()
            out += [{'txid': txid, 'vout': n, 'value': value, 'scriptpubkey': spk} for n, value, spk in keys]
    if pos != len(raw): raise ValueError('the block has an unknown form')
    return out


def fetch_block(explorer: str, block_hash: str) -> bytes:
    req = urllib.request.Request(f"{explorer.rstrip('/')}/api/block/{block_hash}/raw", headers={'User-Agent': 'nostru-sp/1.1'})
    error: Exception = RuntimeError('no answer')
    for wait in (1, 3, 0):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()  # type: ignore[no-any-return]
        except OSError as e:
            error = e
        time.sleep(wait)
    raise RuntimeError(f'Block explorer: {error}')


def all_outputs(explorer: str, block_hash: str, utxos: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The index server forgets a transaction once its outputs are spent, so the whole block is read for those."""
    waiting = {u['scriptpubkey'] for u in utxos if not u.get('spent')}
    try:
        outputs = taproot_outputs(fetch_block(explorer, block_hash), block_hash)
    except ValueError as e:
        raise RuntimeError(f'Block explorer: {e}')
    return [{**o, 'spent': o['scriptpubkey'] not in waiting} for o in outputs]


# ── Txid-targeted scan helpers ────────────────────────────────────────────

def fetch_tx(txid: str) -> dict[str, Any]:
    url = f'https://mempool.space/api/tx/{txid}'
    req = urllib.request.Request(url, headers={
        'Accept': 'application/json',
        'User-Agent': 'nostru-sp/1.0',
    })
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            data = json.loads(r.read())
            if not isinstance(data, dict):
                raise RuntimeError(f'Unexpected response: {type(data).__name__}')
            return data
    except RuntimeError:
        raise
    except Exception as e:
        raise RuntimeError(f'Could not fetch tx from mempool.space: {e}')


# x coordinate of the BIP-341 point that nobody has the key of; a taproot input made with it is skipped
_NUMS_H = '50929b74c1a04954b78b4b6035e97a5e078a5a0f28ec96d547bfee9ace803ac0'


def input_pubkey(inp: dict[str, Any]) -> bytes | None:
    """The public key of a BIP-352 eligible input: P2PKH, P2WPKH, P2SH-P2WPKH or P2TR."""
    prevout   = inp.get('prevout') or {}
    spk       = prevout.get('scriptpubkey') or ''
    ptype     = prevout.get('scriptpubkey_type', '')
    witness   = inp.get('witness') or []
    scriptsig = inp.get('scriptsig') or ''
    key = ''
    if ptype in ('v1_p2tr', 'p2tr') and len(spk) == 68 and spk[:4] == '5120':
        if len(witness) > 1 and witness[-1][:2] == '50':
            witness = witness[:-1]                          # annex
        if len(witness) > 1 and witness[-1][2:66] == _NUMS_H:
            return None
        key = '02' + spk[4:]
    elif ptype in ('v0_p2wpkh', 'p2wpkh') and len(witness) == 2:
        key = witness[1]
    elif ptype == 'p2sh' and len(witness) == 2 and scriptsig[:6] == '160014':
        key = witness[1]
    elif ptype == 'p2pkh' and scriptsig[-68:-66] == '21':   # <signature> <33-byte key>
        key = scriptsig[-66:]
    if len(key) != 66 or key[:2] not in ('02', '03'):
        return None
    try:
        raw = bytes.fromhex(key)
        point_from_bytes(raw)
        return raw
    except ValueError:
        return None


def eligible_pubkeys(vin: list[dict[str, Any]]) -> list[bytes]:
    return [pk for pk in map(input_pubkey, vin) if pk]


def sp_tweak_from_inputs(vin: list[dict[str, Any]]) -> str:
    """Compute BIP-352 tweak point: input_hash * A_sum. Returns 33-byte compressed hex."""
    A_sum: Point = INF
    for pk in eligible_pubkeys(vin):
        A_sum = point_add(A_sum, point_from_bytes(pk))
    if A_sum is None:
        raise ValueError('Sum of input pubkeys is point at infinity')
    A_sum_bytes = point_to_bytes(A_sum)

    # the smallest outpoint of all inputs, also of those without an eligible key
    lowest = min(bytes.fromhex(i['txid'])[::-1] + le32(i['vout']) for i in vin)

    h = int.from_bytes(tagged_hash('BIP0352/Inputs', lowest + A_sum_bytes), 'big') % N
    tweak_pt = point_mul(h, A_sum)
    if tweak_pt is None:
        raise ValueError('Tweak point is point at infinity')
    return point_to_bytes(tweak_pt).hex()


def _fetch_json(url: str) -> Any:
    req = urllib.request.Request(url, headers={
        'Accept': 'application/json', 'User-Agent': 'nostru-sp/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read())
    except Exception as e:
        raise RuntimeError(f'Fetch failed: {e}')


def _fetch_text(url: str) -> str:
    req = urllib.request.Request(url, headers={
        'Accept': 'text/plain', 'User-Agent': 'nostru-sp/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.read().decode().strip()
    except Exception as e:
        raise RuntimeError(f'Fetch failed: {e}')


def check_sp_in_tx(tx: dict[str, Any], b_scan: int, B_spend_b: bytes) -> list[dict[str, Any]]:
    """BIP-352 receive check on a single transaction. Returns matched UTXOs."""
    p2tr: list[tuple[int, bytes, dict[str, Any]]] = []
    for i, out in enumerate(tx.get('vout', [])):
        try:
            spk = bytes.fromhex(out.get('scriptpubkey', ''))
        except ValueError:
            continue
        if len(spk) == 34 and spk[:2] == b'\x51\x20':
            p2tr.append((i, spk[2:], out))
    if not p2tr or not eligible_pubkeys(tx.get('vin', [])):
        return []
    try:
        shared = sp_shared_secret(b_scan, sp_tweak_from_inputs(tx['vin']))
    except Exception:
        return []
    bh = (tx.get('status') or {}).get('block_height', 0)
    found: list[dict[str, Any]] = []
    matched: set[int] = set()
    k = 0
    while True:
        try:
            x_k = sp_output_pubkey(shared, B_spend_b, k)[1:]
        except Exception:
            break
        m = next((idx for idx, (vi, x, _) in enumerate(p2tr)
                  if vi not in matched and x == x_k), None)
        if m is None:
            break
        vi, x_only, out = p2tr[m]
        matched.add(vi)
        found.append({'txid': tx['txid'], 'vout': vi, 'value': out['value'],
                      'x_only_pubkey': x_only.hex(), 'k': k, 'block_height': bh,
                      'shared_secret': shared.hex()})
        k += 1
    return found


_ESPLORA_MAX_BLOCKS = 20
_ESPLORA_WORKERS    = 4


def action_scan_esplora(req: dict[str, Any]) -> dict[str, Any]:
    b_scan    = int(req['scan_priv'], 16)
    B_spend_b = bytes.fromhex(req['spend_pub'])
    birthday  = int(req.get('birthday_height', 0))
    tip_raw   = int(req.get('tip_height', 0))
    explorer  = req.get('explorer', 'https://mempool.space').rstrip('/')

    if not isinstance(explorer, str) or not explorer.startswith('https://'):
        return {'status': 'error', 'error': 'explorer must be an https:// URL'}

    if tip_raw == 0:
        try:
            tip_raw = int(_fetch_text(f'{explorer}/api/blocks/tip/height'))
        except Exception as e:
            return {'status': 'error', 'error': f'Could not fetch chain tip: {e}'}
    tip = tip_raw

    if tip < birthday:
        return {'status': 'error', 'error': f'tip ({tip}) < birthday ({birthday})'}

    n_blocks = tip - birthday + 1
    if n_blocks > _ESPLORA_MAX_BLOCKS:
        return {
            'status': 'error',
            'error': (f'Range too large ({n_blocks} blocks, max {_ESPLORA_MAX_BLOCKS}). '
                      f'Narrow the range or use the SP index server for larger scans.'),
        }

    found: list[dict[str, Any]] = []

    for height in range(birthday, tip + 1):
        try:
            bh_hash  = _fetch_text(f'{explorer}/api/block-height/{height}')
            info     = _fetch_json(f'{explorer}/api/block/{bh_hash}')
            if not isinstance(info, dict):
                raise RuntimeError(f'Unexpected block info for height {height}')
            tx_count = int(info.get('tx_count', 0))
        except Exception as e:
            return {'status': 'error', 'error': f'Block {height} fetch failed: {e}'}

        page_starts = list(range(0, tx_count, 25))

        def _get_page(start: int, _h: str = bh_hash) -> list[dict[str, Any]]:
            url = f'{explorer}/api/block/{_h}/txs' + (f'/{start}' if start else '')
            for wait in (1, 3, 0):
                try:
                    result = _fetch_json(url)
                    if isinstance(result, list): return result
                except RuntimeError:
                    pass
                time.sleep(wait)
            raise RuntimeError(f'Block {height}: some transactions could not be read, so a payment may be missed. Try again later.')

        try:
            with ThreadPoolExecutor(max_workers=_ESPLORA_WORKERS) as pool:
                for page in pool.map(_get_page, page_starts):
                    for tx in page:
                        found.extend(check_sp_in_tx(tx, b_scan, B_spend_b))
        except RuntimeError as e:
            return {'status': 'error', 'error': str(e)}

    return {'status': 'ok', 'utxos': found}


def action_scan_tx(req: dict[str, Any]) -> dict[str, Any]:
    b_scan    = int(req['scan_priv'], 16)
    B_spend_b = bytes.fromhex(req['spend_pub'])
    txid      = req.get('txid', '').strip()
    if not txid:
        return {'status': 'error', 'error': 'txid required'}
    try:
        tx = fetch_tx(txid)
    except RuntimeError as e:
        return {'status': 'error', 'error': str(e)}
    if not eligible_pubkeys(tx.get('vin', [])):
        return {'status': 'error', 'error': 'This transaction cannot hold a Silent Payment: none of its inputs has a usable public key'}
    found = check_sp_in_tx(tx, b_scan, B_spend_b)
    if found:
        try:
            spends = _fetch_json(f'https://mempool.space/api/tx/{txid}/outspends')
            unspent = [u for u in found if not spends[u['vout']]['spent']]
        except Exception:
            unspent = found         # not known; the network refuses a second spend anyway
        if not unspent:
            return {'status': 'error', 'error': 'The payment is yours, but its money was already moved.'}
        found = unspent
    return {'status': 'ok', 'utxos': found}


# ── Sweep transaction builder ──────────────────────────────────────────────

def estimate_fee(n_inputs: int, fee_rate: int) -> int:
    # P2TR key-path: ~57.5 vB/input, P2TR/P2WPKH out: ~43 vB, overhead ~10.5 vB
    vsize = 11 + n_inputs * 58 + 43
    return vsize * fee_rate


def build_sweep_tx(utxos: list[dict[str, Any]], dest_spk: bytes, fee_rate: int, scalars: list[int]) -> tuple[bytes, int, int]:
    total = sum(u['value'] for u in utxos)
    fee   = estimate_fee(len(utxos), fee_rate)
    out_v = total - fee
    if out_v < 546:
        raise ValueError(f"Dust output after fee: {out_v} sats (fee {fee})")

    outputs = [{'value': out_v, 'scriptpubkey': dest_spk.hex()}]
    inputs  = [
        {
            'txid':        u['txid'],
            'vout':        u['vout'],
            'value':       u['value'],
            # P2TR scriptpubkey for this UTXO
            'scriptpubkey': ('5120' + u['x_only_pubkey']),
        }
        for u in utxos
    ]

    sigs = []
    for idx, (scalar) in enumerate(scalars):
        msg = bip341_sighash(2, 0, inputs, outputs, idx)
        sigs.append(schnorr_sign(msg, scalar))

    # Segwit tx serialization
    raw  = le32(2) + b'\x00\x01'               # version | marker | flag
    raw += varint(len(inputs))
    for inp in inputs:
        raw += bytes.fromhex(inp['txid'])[::-1]
        raw += le32(inp['vout'])
        raw += b'\x00'                          # empty scriptSig
        raw += b'\xff\xff\xff\xff'              # sequence
    raw += varint(1)
    raw += le64(out_v)
    raw += varint(len(dest_spk)) + dest_spk
    for sig in sigs:
        raw += varint(1) + varint(len(sig)) + sig   # witness: 1 item
    raw += le32(0)                                   # locktime
    return raw, fee, out_v


# ── Action handlers ────────────────────────────────────────────────────────

def action_identify(_req: dict[str, Any]) -> dict[str, Any]:
    return {'status': 'ok', 'version': '1.1.0', 'name': 'nostru.sp',
            'capabilities': ['scan', 'sweep']}


def action_scan(req: dict[str, Any]) -> dict[str, Any]:
    b_scan    = int(req['scan_priv'], 16)
    B_spend_b = bytes.fromhex(req['spend_pub'])
    server    = req.get('server', DEFAULT_INDEX)
    if not isinstance(server, str) or not server.startswith('https://'):
        return {'status': 'error', 'error': 'server must be an https:// URL'}
    birthday  = int(req.get('birthday_height', 0))
    tip       = int(req.get('tip_height', 0))

    # "tweaks" leaves out the transactions whose outputs are all spent; "tweak-index" has them all
    moved     = req.get('include_moved') is True
    tweaks_of = 'tweak-index' if moved else 'tweaks'
    explorer  = req.get('explorer') or 'https://mempool.space'
    if not isinstance(explorer, str) or not explorer.startswith('https://'):
        return {'status': 'error', 'error': 'explorer must be an https:// URL'}

    try:
        newest = int(index_get(server, 'block-height')['block_height'])
    except (RuntimeError, KeyError, TypeError, ValueError) as e:
        return {'status': 'error', 'error': f'This address does not answer as a Silent Payments index server (BlindBit v1). {e}'}
    if tip <= birthday: tip = min(birthday + 1000, newest)
    if newest < tip <= newest + 3: tip = newest     # the index needs a moment after a new block
    if tip > newest:
        return {'status': 'error', 'error': f'The index server has only reached block {newest}. Use {newest} as the tip height, or try again in a few minutes.'}
    heights = range(max(birthday, TAPROOT_HEIGHT), tip + 1)

    hashes: dict[int, str] = {}

    def fetch(height: int) -> tuple[list[str], dict[str, Any]]:
        tweaks = index_get(server, f'{tweaks_of}/{height}?dustLimit={SMALLEST_PAYMENT}') or []
        if not tweaks: return [], {'data': '', 'block_hash': ''}
        filt = index_get(server, f'filter/new-utxos/{height}')
        hashes[height] = bytes.fromhex(filt['block_hash']).hex()
        return tweaks, filt

    found: list[dict[str, Any]] = []
    # the search itself takes all processor cores, but starting them pays off only for many blocks
    cores = ProcessPoolExecutor(os.cpu_count()) if len(heights) >= 30 and __name__ == '__main__' else None
    try:
        with ThreadPoolExecutor(_INDEX_WORKERS) as net:
            for part in (heights[i:i + 100] for i in range(0, len(heights), 100)):
                blocks = net.map(fetch, part)
                if cores:
                    jobs = [cores.submit(block_matches, t, f, b_scan, B_spend_b) for t, f in blocks]
                    results = [j.result() for j in jobs]
                else:
                    results = [block_matches(t, f, b_scan, B_spend_b) for t, f in blocks]
                for height, secrets in zip(part, results):
                    if secrets:
                        outputs = index_get(server, f'utxos/{height}') or []
                        if moved: outputs = all_outputs(explorer, hashes[height], outputs)
                        found += match_outputs(outputs, secrets, B_spend_b, height, moved)
    except Exception as e:
        return {'status': 'error', 'error': str(e) or type(e).__name__}
    finally:
        if cores: cores.shutdown()
    return {'status': 'ok', 'utxos': found, 'tip': tip}


def action_sweep(req: dict[str, Any]) -> dict[str, Any]:
    b_spend  = int(req['spend_priv'], 16)
    utxos    = req['utxos']
    dest     = req['destination']
    fee_rate = int(req.get('fee_rate', 10))

    try:
        dest_spk = spk_from_address(dest)
    except ValueError as e:
        return {'status': 'error', 'error': f"Bad destination: {e}"}

    scalars = [
        sp_spend_scalar(b_spend, bytes.fromhex(u['shared_secret']), u['k'])
        for u in utxos
    ]

    try:
        raw, fee, amount = build_sweep_tx(utxos, dest_spk, fee_rate, scalars)
    except ValueError as e:
        return {'status': 'error', 'error': str(e)}

    return {
        'status':     'ok',
        'raw_tx':     raw.hex(),
        'fee_sats':   fee,
        'amount_sats': amount,
    }


ACTIONS = {
    'identify':      action_identify,
    'scan':          action_scan,
    'scan_tx':       action_scan_tx,
    'scan_esplora':  action_scan_esplora,
    'sweep':         action_sweep,
}


# ── Native messaging protocol ──────────────────────────────────────────────

_MAX_MSG = 1_048_576  # Chrome native messaging hard cap: 1 MB

def recv() -> dict[str, Any]:
    header = sys.stdin.buffer.read(4)
    if len(header) < 4:
        raise EOFError
    length = struct.unpack('<I', header)[0]
    if length > _MAX_MSG:
        raise ValueError(f'message too large: {length} bytes')
    return json.loads(sys.stdin.buffer.read(length))  # type: ignore[no-any-return]


def send(msg: dict[str, Any]) -> None:
    data = json.dumps(msg, separators=(',', ':')).encode()
    sys.stdout.buffer.write(struct.pack('<I', len(data)) + data)
    sys.stdout.buffer.flush()


def main() -> None:
    while True:
        try:
            req = recv()
        except (EOFError, struct.error, json.JSONDecodeError):
            break
        action  = req.get('action', '')
        handler = ACTIONS.get(action)
        if handler is None:
            send({'status': 'error', 'error': f'unknown action: {action}'})
            continue
        try:
            send(handler(req))
        except Exception as e:
            send({'status': 'error', 'error': str(e)})


if __name__ == '__main__':
    main()
