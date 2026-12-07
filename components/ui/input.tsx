"use client";

import * as React from "react";
import {
  SmoothInput,
  type SmoothInputProps,
  type SmoothInputType,
} from "@/components/ui/smooth-input";

export type InputProps = Omit<SmoothInputProps, "type"> & {
  type?: SmoothInputType;
};

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ ...props }, ref) => {
    return <SmoothInput ref={ref} {...props} />;
  },
);
Input.displayName = "Input";

export { Input, SmoothInput };
