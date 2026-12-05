import React from "react";

import { cn } from "./cn";
import { TEXT_INPUT_CLASS } from "./styles";

/** Native input props (`value`, `onChange`, `placeholder`, `type`, …). */
export type TextInputProps = React.InputHTMLAttributes<HTMLInputElement>;

/**
 * Styled text input. Sizing, width, monospace, and text color are appended by
 * the caller so each field keeps its original look.
 *
 * Forwards its ref (used by `useInputManager` to focus search, and by the
 * cover-permission dialog to select the first field automatically).
 * Defaults to `type="text"`.
 */
export const TextInput = React.forwardRef<HTMLInputElement, TextInputProps>(
  ({ className, type = "text", ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(TEXT_INPUT_CLASS, className)}
      {...props}
    />
  )
);

TextInput.displayName = "TextInput";
