import type { SignerAction } from './policy';

export type NIP07Method =
  | 'getPublicKey'
  | 'signEvent'
  | 'getRelays'
  | 'nip04.encrypt'
  | 'nip04.decrypt'
  | 'nip44.encrypt'
  | 'nip44.decrypt';

export interface WindowNip07Request {
  ext: 'nostru';
  type: 'nip07-request';
  id: string;
  method: NIP07Method;
  params?: unknown;
}

export interface WindowNip07Response {
  ext: 'nostru';
  type: 'nip07-response';
  id: string;
  result?: unknown;
  error?: string;
}

export interface BridgeNip07Request {
  type: 'nip07-request';
  id: string;
  method: NIP07Method;
  params?: unknown;
}

export interface ApprovalResult {
  type: 'nip07-approval-result';
  requestId: string;
  approved: boolean;
  remember: boolean;
}

export interface RequestPreview {
  facts?: [string, string][]; // what matters most, said first
  content?: string;
  letters?: number; // of the whole text
  cut?: boolean;
  tags?: string[];
  moreTags?: number;
  at?: number; // the date that it would carry, when that is not now
  peer?: string;
}

export interface PendingApproval {
  requestId: string;
  origin: string;
  pubkey: string;
  method: NIP07Method;
  action: SignerAction;
  preview: RequestPreview;
}
