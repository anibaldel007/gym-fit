export type AuthFormState = {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors?: Record<string, string[] | undefined>;
};

export const initialAuthState: AuthFormState = {
  status: "idle",
  message: null,
};
