export interface Sandbox {
  readonly root: string;
  readonly write: (path: string, text: string) => void;
  readonly append: (path: string, text: string) => void;
  readonly replace: (path: string, from: string | RegExp, to: string) => void;
  readonly remove: (path: string) => void;
  readonly git: (...args: string[]) => Promise<string>;
  readonly run: (...command: string[]) => Promise<string>;
}

export interface HonestChange {
  readonly name: string;
  readonly apply: (sandbox: Sandbox) => void | Promise<void>;
}

export interface Violation extends HonestChange {
  readonly step: string;
  readonly says: RegExp;
}
