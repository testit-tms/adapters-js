/**
 * Framework step collector for WDIO.
 * Mocha reporter is forced to NOOP under WDIO, so steps live here instead of mocha addSteps.
 */

export type FrameworkStepDefinition = {
  title: string;
  description: string;
  steps: FrameworkStepDefinition[];
};

export type FrameworkStepResult = {
  title: string;
  description: string;
  steps: FrameworkStepResult[];
  outcome: "Passed" | "Failed";
  startedOn: Date;
  completedOn: Date;
  duration: number;
};

const currentSteps: FrameworkStepDefinition[] = [];
const currentStepResults: FrameworkStepResult[] = [];

export function resetFrameworkSteps(): void {
  currentSteps.length = 0;
  currentStepResults.length = 0;
}

export function snapshotFrameworkSteps(): {
  steps: FrameworkStepDefinition[];
  stepResults: FrameworkStepResult[];
} {
  return {
    steps: currentSteps.map((s) => ({
      ...s,
      steps: (s.steps || []).map((c) => ({ ...c, steps: [...(c.steps || [])] })),
    })),
    stepResults: currentStepResults.map((s) => ({
      ...s,
      steps: (s.steps || []).map((c) => ({ ...c, steps: [...(c.steps || [])] })),
    })),
  };
}

export async function step<T>(
  title: string,
  fn: (helpers: {
    addChild: (def: FrameworkStepDefinition, result: FrameworkStepResult) => void;
  }) => Promise<T> | T
): Promise<T> {
  const startedOn = new Date();
  let outcome: "Passed" | "Failed" = "Passed";
  const childSteps: FrameworkStepDefinition[] = [];
  const childStepResults: FrameworkStepResult[] = [];
  try {
    return await fn({
      addChild(def, result) {
        childSteps.push(def);
        childStepResults.push(result);
      },
    });
  } catch (err) {
    outcome = "Failed";
    throw err;
  } finally {
    const completedOn = new Date();
    currentSteps.push({
      title,
      description: "",
      steps: childSteps.map((c) => ({ ...c, steps: [...(c.steps || [])] })),
    });
    currentStepResults.push({
      title,
      description: "",
      steps: childStepResults.map((c) => ({ ...c, steps: [...(c.steps || [])] })),
      outcome,
      startedOn,
      completedOn,
      duration: completedOn.getTime() - startedOn.getTime(),
    });
  }
}
