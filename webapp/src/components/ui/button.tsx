import React from "react";
import { cn } from "@/lib/utils";

type ButtonVariant = "default" | "secondary" | "outline" | "destructive" | "ghost";
type ButtonSize = "default" | "sm" | "icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variantClass: Record<ButtonVariant, string> = {
  default:
    "bg-slate-900 text-white hover:bg-slate-800 border border-slate-900",
  secondary:
    "bg-slate-100 text-slate-900 hover:bg-slate-200 border border-slate-200",
  outline:
    "bg-transparent text-slate-900 border border-slate-200 hover:bg-slate-100",
  destructive:
    "bg-red-600 text-white hover:bg-red-500 border border-red-600",
  ghost: "bg-transparent text-slate-600 hover:bg-slate-100 border border-transparent",
};

const sizeClass: Record<ButtonSize, string> = {
  default: "h-10 px-4 py-2 rounded-md text-sm font-medium",
  sm: "h-9 px-3 rounded-md text-sm font-medium",
  icon: "h-9 w-9 rounded-md grid place-items-center",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(sizeClass[size], variantClass[variant], "transition-colors", className)}
      {...props}
    />
  )
);
Button.displayName = "Button";
