interface CountUpProps {
  value: number;
  duration?: number;
  className?: string;
}

export function CountUp({ value, className }: CountUpProps) {
  return <span className={className}>{value}</span>;
}
