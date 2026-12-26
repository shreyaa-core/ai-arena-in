import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { cn } from "../../utils/cn.js";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-sm text-sm font-semibold uppercase tracking-wider cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "btn-3d bg-[#3F4A3C] text-[#F1F5F9] border border-[#586754] hover:bg-[#4E5C4A]",
        hero: "btn-3d edge-gold bg-[#D99B26] text-[#0D1014] font-bold border border-[#EAB54B] hover:bg-[#E5A935]",
        destructive: "btn-3d edge-red bg-[#B93838] text-white border border-[#D45252] hover:bg-[#CE4242]",
        outline: "btn-3d border border-[#384352] bg-[#161C24] text-[#D8DEE9] hover:border-[#D99B26] hover:text-white",
        secondary: "btn-3d border border-[#2D3642] bg-[#1E252F] text-[#CBD5E1] hover:bg-[#27303D]",
        ghost: "text-[#94A3B8] hover:bg-[#1E252F] hover:text-white",
      },
      size: {
        default: "h-10 px-4 py-2 text-sm",
        sm: "h-8 px-3 text-xs",
        lg: "h-12 px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

const Button = React.forwardRef(function Button(
  { className, variant, size, asChild = false, ...props },
  ref,
) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
  );
});

export { Button, buttonVariants };
