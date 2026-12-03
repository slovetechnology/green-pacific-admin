import { Children, useRef, type FormEvent, type ReactNode } from "react";

export interface WizardStep {
  title: string;
  hint?: string;
}

const FIELDS = "input, select, textarea";

/**
 * A long form split into steps, one shown at a time. Every step stays mounted (the others are only
 * hidden), so the form keeps one set of state and submits exactly what it did as a single page.
 *
 * - Next checks the fields of the current step with the browser's own validation before moving on.
 * - When the browser refuses a submit because a field on another step is invalid, that step opens.
 * - `actions` (the form's submit and cancel buttons) show on the last step; `step` is controlled so the
 *   page can open the step that holds an error it found itself.
 */
export function FormWizard({
  steps,
  step,
  onStepChange,
  actions,
  children,
}: {
  steps: WizardStep[];
  step: number;
  onStepChange: (step: number) => void;
  actions: ReactNode;
  children: ReactNode;
}) {
  const panels = Children.toArray(children);
  const refs = useRef<(HTMLElement | null)[]>([]);
  const last = steps.length - 1;

  function stepIsValid(i: number) {
    const panel = refs.current[i];
    if (!panel) return true;
    const invalid = [...panel.querySelectorAll<HTMLInputElement>(FIELDS)].find((f) => !f.checkValidity());
    if (!invalid) return true;
    invalid.reportValidity();
    return false;
  }

  function go(to: number) {
    // Moving forward checks every step on the way; going back never blocks.
    for (let i = step; i < to; i++) {
      if (!stepIsValid(i)) {
        onStepChange(i);
        return;
      }
    }
    onStepChange(to);
    refs.current[to]?.closest(".wizard")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function onInvalid(e: FormEvent) {
    const i = refs.current.findIndex((p) => p?.contains(e.target as Node));
    if (i >= 0 && i !== step && refs.current[step]?.querySelector(":invalid") == null) onStepChange(i);
  }

  return (
    <div className="wizard" onInvalidCapture={onInvalid}>
      <ol className="wizard-steps" aria-label="Form steps">
        {steps.map((s, i) => (
          <li key={s.title} className={i === step ? "is-current" : i < step ? "is-done" : undefined}>
            <button type="button" onClick={() => go(i)} aria-current={i === step ? "step" : undefined}>
              <span className="wizard-dot" aria-hidden="true">{i < step ? "✓" : i + 1}</span>
              <span className="wizard-step-text">
                <span className="wizard-step-title">{s.title}</span>
                {s.hint && <span className="wizard-step-hint">{s.hint}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="wizard-progress" aria-hidden="true">
        <span style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
      </div>

      {panels.map((panel, i) => (
        <section
          key={steps[i]?.title ?? i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="wizard-panel"
          hidden={i !== step}
          aria-label={steps[i]?.title}
        >
          <header className="wizard-panel-head">
            <span className="eyebrow">
              Step {i + 1} of {steps.length}
            </span>
            <h2>{steps[i]?.title}</h2>
            {steps[i]?.hint && <p>{steps[i].hint}</p>}
          </header>
          {panel}
        </section>
      ))}

      <div className="wizard-foot">
        {step > 0 && (
          <button type="button" className="btn-secondary btn" onClick={() => go(step - 1)}>
            ← Back
          </button>
        )}
        <div className="wizard-foot-end">
          {step < last ? (
            <button type="button" className="btn" onClick={() => go(step + 1)}>
              Continue →
            </button>
          ) : (
            actions
          )}
        </div>
      </div>
    </div>
  );
}
