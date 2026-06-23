import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, ShieldCheck, RotateCcw } from "lucide-react";
import { hasPasscode, setPasscode, verifyPasscode, resetEverything } from "@/lib/auth/lock";
import { toast } from "sonner";
import logo from "@/assets/logo.jpg";

export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [mode, setMode] = useState<"setup" | "unlock">(hasPasscode() ? "unlock" : "setup");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (mode === "setup") {
        if (pin.length < 4) return toast.error("Passcode must be at least 4 digits");
        if (pin !== pin2) return toast.error("Passcodes do not match");
        await setPasscode(pin);
        toast.success("Passcode set. Device locked to this passcode.");
        onUnlock();
      } else {
        const ok = await verifyPasscode(pin);
        if (!ok) {
          setPin("");
          return toast.error("Wrong passcode");
        }
        onUnlock();
      }
    } finally {
      setBusy(false);
    }
  };

  const factoryReset = () => {
    if (!confirm("This will erase the passcode AND all local data (bills, customers, settings). Continue?")) return;
    resetEverything();
    setMode("setup");
    setPin("");
    setPin2("");
    toast.success("All local data erased. Set a new passcode.");
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <Card className="w-full max-w-sm p-6">
        <div className="flex flex-col items-center text-center mb-5">
          <img src={logo} alt="ADM" className="w-16 h-16 rounded-md object-contain border border-border/60 bg-cream mb-3" />
          <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">ADM Audit Console</div>
          <h1 className="font-serif text-2xl text-primary mt-1 flex items-center gap-2">
            {mode === "setup" ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            {mode === "setup" ? "Set Device Passcode" : "Enter Passcode"}
          </h1>
          <p className="text-xs text-muted-foreground mt-2">
            {mode === "setup"
              ? "Choose a 4-8 digit passcode. Stored only on this device — never sent online."
              : "This device is locked. Enter your passcode to continue."}
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Passcode</Label>
            <Input
              type="password"
              inputMode="numeric"
              autoFocus
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              className="text-center text-2xl tracking-[0.5em] font-mono"
              placeholder="••••"
            />
          </div>
          {mode === "setup" && (
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Confirm Passcode</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={pin2}
                onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && submit()}
                className="text-center text-2xl tracking-[0.5em] font-mono"
                placeholder="••••"
              />
            </div>
          )}
          <Button onClick={submit} disabled={busy} className="w-full bg-primary">
            {mode === "setup" ? "Set Passcode & Continue" : "Unlock"}
          </Button>
        </div>

        <div className="mt-5 pt-4 border-t border-border/60 text-center">
          <button
            onClick={factoryReset}
            className="text-[11px] text-muted-foreground hover:text-destructive inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" /> Forgot passcode — factory reset
          </button>
          <div className="text-[10px] text-muted-foreground mt-2">
            Data is stored locally on this device only. No cloud, no login server.
          </div>
        </div>
      </Card>
    </div>
  );
}
