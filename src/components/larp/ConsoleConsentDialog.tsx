import React from "react";
import { Check, Lock } from "lucide-react";
import { Button } from "../ui/Button";
import { Dialog, DialogActions } from "../ui/Dialog";

interface ConsoleConsentDialogProps {
  open: boolean;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  onAccept: () => void;
  onDecline: () => void;
}

export const ConsoleConsentDialog: React.FC<ConsoleConsentDialogProps> = ({
  open,
  checked,
  onCheckedChange,
  onAccept,
  onDecline,
}) => (
  <Dialog
    open={open}
    onOpenChange={(next) => {
      if (!next) onDecline();
    }}
    title="Console presence disclosure"
    description="Read this before enabling PlayStation or Xbox presence."
    icon={<Lock className="h-4 w-4" />}
    size="md"
    footer={
      <DialogActions
        secondary={
          <Button variant="ghost" onClick={onDecline}>
            Cancel
          </Button>
        }
        primary={
          <Button
            variant="primary"
            disabled={!checked}
            onClick={onAccept}
            icon={<Check className="h-3.5 w-3.5" />}
          >
            Agree &amp; enable
          </Button>
        }
      />
    }
  >
    <div className="space-y-3 text-[11.5px] leading-5 text-[var(--text-secondary)]">
      <p>
        LunarQuest&apos;s console presets are <strong>cosmetic Rich Presence</strong>. They never
        connect to PlayStation Network or Xbox Live, and they cannot make Discord show the{" "}
        <code className="font-mono text-[10.5px]">Playing on PlayStation</code> header — Discord
        reserves that line for genuinely console-linked accounts.
      </p>
      <ul className="space-y-2">
        <li className="flex gap-2">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
          <span>Discord renders the platform name and the PS/Xbox crest on your activity card.</span>
        </li>
        <li className="flex gap-2">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
          <span>Console-only Discord Quests are skipped, so this does not farm console campaigns.</span>
        </li>
        <li className="flex gap-2">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
          <span>You can stop the broadcast or switch back to PC at any time.</span>
        </li>
      </ul>
      <p className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 text-[10.5px] leading-5 text-[var(--text-tertiary)]">
        Misrepresenting your platform may violate Discord&apos;s Terms of Service. You accept that
        risk yourself; LunarQuest does not guarantee your account&apos;s safety.
      </p>
      <label className="flex cursor-pointer items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2.5 text-[11px] leading-5 text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onCheckedChange(event.target.checked)}
          className="mt-1 h-3.5 w-3.5 shrink-0 accent-[var(--text-primary)]"
        />
        <span>
          I understand this is a cosmetic simulation, not a PlayStation or Xbox connection, and I
          accept the risk.
        </span>
      </label>
    </div>
  </Dialog>
);
