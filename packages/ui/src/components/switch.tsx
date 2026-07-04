import * as React from "react"
import { cn } from "../lib/utils"

export interface SwitchProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

const Switch = React.forwardRef<HTMLInputElement, SwitchProps>(
  ({ className, checked = false, onCheckedChange, ...props }, ref) => {
    const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      if (props.disabled) return;
      onCheckedChange?.(!checked);
    };

    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={props.disabled}
        onClick={handleToggle}
        className={cn(
          "inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "bg-primary" : "bg-muted/80 border-border/60",
          className
        )}
      >
        <span
          className={cn(
            "pointer-events-none block h-4.5 w-4.5 rounded-full bg-foreground shadow-md ring-0 transition-transform duration-200",
            checked ? "translate-x-4.5 bg-primary-foreground" : "translate-x-0"
          )}
        />
        {/* Hidden input to support form actions and access ref */}
        <input
          type="checkbox"
          checked={checked}
          readOnly
          ref={ref}
          className="sr-only"
          {...props}
        />
      </button>
    )
  }
)
Switch.displayName = "Switch"

export { Switch }
