export interface MutationRun {
  readonly root: string;
  readonly files: readonly string[];
  readonly read: (path: string) => string;
  readonly domainsFolder: string;
  readonly domains: readonly string[];
  readonly searchFirst: readonly string[];
}
