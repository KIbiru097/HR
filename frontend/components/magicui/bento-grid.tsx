import { type ComponentPropsWithoutRef, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface BentoGridProps extends ComponentPropsWithoutRef<"div"> {
  children: ReactNode;
  className?: string;
}

interface BentoCardProps extends ComponentPropsWithoutRef<"div"> {
  name: string;
  className?: string;
  background?: ReactNode;
  Icon: React.ElementType;
  description: string;
  value?: ReactNode;
  badge?: ReactNode;
  cta?: string;
  onAction?: () => void;
}

export function BentoGrid({ children, className, ...props }: BentoGridProps) {
  return (
    <div
      className={cn(
        "grid w-full grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function BentoCard({
  name,
  className,
  background,
  Icon,
  description,
  value,
  badge,
  cta,
  onAction,
  ...props
}: BentoCardProps) {
  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xs transition-all duration-200 hover:border-indigo-300/80 hover:shadow-md dark:hover:border-indigo-700/70 motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      {background && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-80">
          {background}
        </div>
      )}

      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg border border-indigo-200/70 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/70 dark:text-indigo-300">
          <Icon className="size-5" aria-hidden="true" />
        </div>
        {badge}
      </div>

      <div className="relative z-10 mt-4">
        {value !== undefined && (
          <div className="text-3xl font-bold tracking-tight text-foreground tabular-nums">
            {value}
          </div>
        )}
        <h3 className="mt-1 text-sm font-semibold text-foreground">{name}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      </div>

      {cta && onAction && (
        <div className="relative z-10 mt-4 pt-3 border-t border-border/60">
          <Button variant="ghost" size="sm" className="-ml-2 h-7 px-2 text-xs text-primary" onClick={onAction}>
            {cta}
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </Button>
        </div>
      )}
    </div>
  );
}
