import { describe, expect, it } from 'vitest';
import { safeName } from '../dm/files';
import { showsHere } from '../dm/kinds';
import { markRecorded, prepareVoice, soundType, voiceName, voiceOf, withTitle } from './voice';

describe('a voice message', () => {
  it('has a type that Nostru plays, and its length in its name', () => {
    for (const only of ['audio/mp4', 'audio/webm']) expect(showsHere(soundType(type => type.startsWith(only))!.split(';')[0])).toBe(true);
    expect(soundType(() => true)).toContain('audio/mp4');
    expect(soundType(() => false)).toBeUndefined();
    expect(voiceName('audio/mp4', 42.4)).toBe('voice 0.42.m4a');
    expect(voiceOf(voiceName('audio/webm', 3723))).toEqual({ title: '', length: '1:02:03' });
    expect(voiceOf(voiceName('audio/webm', 0))?.length).toBe('0:01');
    expect([voiceOf('holiday.m4a'), voiceOf(undefined)]).toEqual([null, null]);
  });

  it('can have a title, which stays when a message brings it', () => {
    const named = withTitle('voice 0.42.m4a', '  Plan: what/when?  in May ');
    expect(named).toBe('Plan what when in May 0.42.m4a');
    expect(safeName(named)).toBe(named);
    expect(voiceOf(named)).toEqual({ title: 'Plan what when in May', length: '0:42' });
    expect(withTitle(named, ' ')).toBe('voice 0.42.m4a');
    expect(withTitle('holiday.m4a', 'x')).toBe('holiday.m4a');
  });
});

it('takes only a recording of this window for a post', async () => {
  const file = (name: string, type = 'audio/mp4') => Object.assign(new File(['abc'], name, { type }), { arrayBuffer: async () => new TextEncoder().encode('abc').buffer });
  await expect(prepareVoice(file('voice 0.42.m4a'))).rejects.toThrow('only a voice that you record here');
  expect(await prepareVoice(markRecorded(file('voice 0.42.m4a')))).toMatchObject({ type: 'audio/mp4', width: 0 });
  await expect(prepareVoice(markRecorded(file('voice 0.42.m4a', 'text/html')))).rejects.toThrow();
});
