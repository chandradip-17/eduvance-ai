export type ActionState = {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
  redirectTo?: string;
  /** Extra lines shown in the form, such as skipped CSV rows. */
  details?: string[];
  at: number;
} | null;

export type FormAction = (state: ActionState, formData: FormData) => Promise<ActionState>;
