import { describe, expect, it } from "vitest";
import {
  ANALOG_WORKSPACE_CSS_VARIABLES,
  resolveAnalogWorkspacePresentationVariables,
} from "./analog-workspace-presentation";

describe("resolveAnalogWorkspacePresentationVariables", () => {
  it("formats a square geometry's size as a px-suffixed CSS custom property", () => {
    const vars = resolveAnalogWorkspacePresentationVariables(440, 440);
    expect(vars[ANALOG_WORKSPACE_CSS_VARIABLES.dialSize]).toBe("440px");
  });

  it("produces exactly the one documented custom property key", () => {
    const vars = resolveAnalogWorkspacePresentationVariables(300, 300);
    expect(Object.keys(vars)).toEqual([ANALOG_WORKSPACE_CSS_VARIABLES.dialSize]);
  });

  it("defensively uses the smaller dimension if width and height ever differ", () => {
    const vars = resolveAnalogWorkspacePresentationVariables(300, 250);
    expect(vars[ANALOG_WORKSPACE_CSS_VARIABLES.dialSize]).toBe("250px");
  });

  it("is deterministic for the same inputs", () => {
    const a = resolveAnalogWorkspacePresentationVariables(360, 360);
    const b = resolveAnalogWorkspacePresentationVariables(360, 360);
    expect(a).toEqual(b);
  });
});
