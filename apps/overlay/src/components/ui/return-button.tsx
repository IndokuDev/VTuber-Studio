import { Button } from "./button";
import { cn } from "@/lib/utils";

export default function ReturnButton({ icon, text, onClick, variant, size, className }: { icon: React.ReactNode, text: string, onClick: () => void, variant?: "default" | "secondary" | "destructive" | "outline" | "ghost" | "link", size?: "default" | "sm" | "lg" | "icon", className?: string }) {
  return (
    <Button className={cn("flex items-center gap-2", className)} size={size || "default"} variant={variant || "default"} onClick={onClick}>
      {icon}
      {text}
    </Button>
  )
}