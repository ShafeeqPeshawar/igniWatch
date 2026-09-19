import { type ComponentPropsWithoutRef, type ElementType } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost";

const baseClasses =
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition duration-150 disabled:pointer-events-none disabled:opacity-50 h-11 px-5";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-accent-solid text-white hover:bg-accent-solid-hover",
  secondary:
    "bg-surface text-foreground border border-border hover:border-accent/40",
  ghost: "text-foreground-muted hover:text-foreground",
};

type ButtonProps<T extends ElementType> = {
  as?: T;
  variant?: ButtonVariant;
} & ComponentPropsWithoutRef<T>;

export function Button<T extends ElementType = "button">({
  as,
  variant = "primary",
  className = "",
  ...props
}: ButtonProps<T>) {
  const Component = as ?? "button";
  const classes = `${baseClasses} ${variantClasses[variant]} ${className}`.trim();

  return <Component className={classes} {...props} />;
}
