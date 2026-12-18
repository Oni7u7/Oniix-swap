import { SwapFooter } from "@/components/swap/SwapFooter";
import { SwapShell } from "@/components/swap/SwapShell";

export default function SwapPage() {
  return (
    <div className="sw">
      <a href="#swap" className="sw-skip">
        Saltar al swap
      </a>
      <SwapShell />
      <SwapFooter />
    </div>
  );
}
