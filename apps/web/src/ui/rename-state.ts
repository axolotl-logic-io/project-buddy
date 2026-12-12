// The result of saving a quest title.
type RenameState =
  | { readonly kind: "idle" }
  | { readonly kind: "saved"; readonly name: string }
  | { readonly kind: "invalid"; readonly message: string };

export type { RenameState };
