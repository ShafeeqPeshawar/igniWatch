import { type ComponentPropsWithoutRef, type ElementType } from "react";

type CardProps<T extends ElementType> = {
  as?: T;
} & ComponentPropsWithoutRef<T>;

export function Card<T extends ElementType = "div">({
  as,
  className = "",
  ...props
}: CardProps<T>) {
  const Component = as ?? "div";
  const classes = `rounded-lg border border-border bg-surface p-6 shadow-sm ${className}`.trim();

  return <Component className={classes} {...props} />;
}
