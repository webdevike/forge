import { z } from "zod";

const mutant = z
  .object({
    file: z.string(),
    line: z.number(),
    lastLine: z.number(),
    change: z.string(),
    expression: z.string(),
    isDetail: z.boolean(),
    status: z.enum(["killed", "survived", "uncovered"]),
    killedBy: z.array(z.string()).readonly(),
  })
  .readonly();

const testCase = z.object({ id: z.string(), file: z.string(), declaration: z.string() }).readonly();

export const killMatrix = z
  .object({ mutants: z.array(mutant).readonly(), tests: z.array(testCase).readonly() })
  .readonly();

export type Mutant = z.infer<typeof mutant>;
export type MutantStatus = Mutant["status"];
export type TestCase = z.infer<typeof testCase>;
export type KillMatrix = z.infer<typeof killMatrix>;
