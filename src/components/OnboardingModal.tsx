import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Heart,
  Info,
  Scale,
  Wifi,
  WifiOff,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";
import { ONBOARDING_POLICY_VERSION } from "../data/policy";
import {
  getConnectionMode,
  setConnectionMode,
  type ConnectionMode,
} from "../lib/connectionMode";
import { sendTelemetryHeartbeat } from "../lib/telemetry";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  detectedOs?: string;
  onOpenLegal?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onClose,
  detectedOs = "macos",
  onOpenLegal,
}) => {
  const [currentStep, setCurrentStep] = useState(0);
  // Resolved from the backend on open; never inferred from a previous app version.
  const [hasPreviouslyAccepted, setHasPreviouslyAccepted] = useState(false);
  const [agreeTosRisk, setAgreeTosRisk] = useState(false);
  const [agreeEula, setAgreeEula] = useState(false);
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [agreeAge, setAgreeAge] = useState(false);
  const [agreeDisclaimer, setAgreeDisclaimer] = useState(false);
  const [selectedMode, setSelectedMode] = useState<ConnectionMode>(() => getConnectionMode());

  useEffect(() => {
    if (!isOpen) return;
    setCurrentStep(0);
    setSelectedMode(getConnectionMode());
    invoke<boolean>("check_onboarding_accepted")
      .then((accepted) => {
        // Backend acceptance is keyed to the static policy version and is authoritative. Local
        // flags are only a fallback when the command itself is unavailable.
        setHasPreviouslyAccepted(accepted);
        if (accepted) {
          setAgreeTosRisk(true);
          setAgreeEula(true);
          setAgreePrivacy(true);
          setAgreeAge(true);
          setAgreeDisclaimer(true);
        }
      })
      .catch(() => {
        const accepted =
          localStorage.getItem("lunarquest_eula_accepted_v1") === "true" &&
          localStorage.getItem("lunarquest_tos_risk_accepted_v1") === "true" &&
          localStorage.getItem("lunarquest_privacy_accepted_v1") === "true" &&
          localStorage.getItem("lunarquest_age_eligible_v1") === "true";
        setHasPreviouslyAccepted(accepted);
        if (accepted) {
          setAgreeTosRisk(true);
          setAgreeEula(true);
          setAgreePrivacy(true);
          setAgreeAge(true);
          setAgreeDisclaimer(true);
        }
      });
  }, [isOpen]);

  const detected = detectedOs.toLowerCase();
  const osName =
    detected.includes("mac") || detected.includes("darwin")
      ? "macOS"
      : detected.includes("win")
        ? "Windows"
        : "Linux";

  const openKofi = () => {
    const url = "https://ko-fi.com/1tslunar";
    void openUrl(url).catch(() => undefined);
  };

  const steps = [
    {
      title: "Compliance & Agreement",
      subtitle: "Independent runner agreement",
      icon: Scale,
      content: (
        <div className="space-y-3">
          <div className="rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-sunken)] p-3">
            <div className="flex gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-primary)]" />
              <div className="space-y-2 text-[10px] leading-relaxed text-[var(--text-secondary)]">
                <p>
                  <strong className="text-[var(--text-primary)]">Violation of Discord Terms of Service</strong>
                  <br />
                  Completing Discord Quests without downloading and running the official game client is
                  inconsistent with Discord&apos;s Terms of Service and Quests Community Guidelines.
                </p>
                <p>
                  <strong className="text-[var(--text-primary)]">Risk of Quest Suspension</strong>
                  <br />
                  If Discord&apos;s automated detection identifies simulated activity, your quest access or
                  ability to earn quest rewards may be temporarily suspended for a few weeks.
                </p>
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2">
            <input
              type="checkbox"
              checked={agreeTosRisk}
              onChange={(event) => setAgreeTosRisk(event.target.checked)}
              className="ui-check mt-0.5"
            />
            <span className="text-[9.5px] leading-4 text-[var(--text-secondary)]">
              I understand that completing quests without downloading the game violates Discord&apos;s ToS,
              my quest access might be suspended for a few weeks, and neither LunarQuest nor anyone else
              can guarantee my account&apos;s 100% safety.
            </span>
          </label>

          <div className="space-y-1.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 font-mono text-[9px]">
            <div className="flex items-center gap-1.5 text-[var(--success)]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Independent local emulator · Zero token access</span>
            </div>
            <div className="flex items-center gap-1.5 text-[var(--text-tertiary)]">
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>Not affiliated with Discord Inc. or game publishers</span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={agreeEula}
                onChange={(event) => setAgreeEula(event.target.checked)}
                className="ui-check mt-0.5"
              />
              <span className="text-[9.5px] leading-4 text-[var(--text-secondary)]">
                I accept the{" "}
                <button
                  type="button"
                  onClick={() => onOpenLegal?.()}
                  className="font-medium text-[var(--text-primary)] underline underline-offset-2"
                >
                  Terms &amp; EULA
                </button>
                .
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={agreePrivacy}
                onChange={(event) => setAgreePrivacy(event.target.checked)}
                className="ui-check mt-0.5"
              />
              <span className="text-[9.5px] leading-4 text-[var(--text-secondary)]">
                I have read the{" "}
                <button
                  type="button"
                  onClick={() => onOpenLegal?.()}
                  className="font-medium text-[var(--text-primary)] underline underline-offset-2"
                >
                  Privacy Policy
                </button>
                . LunarQuest stores no username, handle, or external sign-in identity.
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={agreeAge}
                onChange={(event) => setAgreeAge(event.target.checked)}
                className="ui-check mt-0.5"
              />
              <span className="text-[9.5px] leading-4 text-[var(--text-secondary)]">
                I am at least 13 years old, or the minimum digital-consent age in my jurisdiction, and I
                have parent or guardian consent if I am a minor.
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={agreeDisclaimer}
                onChange={(event) => setAgreeDisclaimer(event.target.checked)}
                className="ui-check mt-0.5"
              />
              <span className="text-[9.5px] leading-4 text-[var(--text-secondary)]">
                I understand this tool operates locally and independently.
              </span>
            </label>
            <p className="font-mono text-[8px] leading-3 text-[var(--text-tertiary)]">
              Consent record: policy v{ONBOARDING_POLICY_VERSION} · patch releases do not re-prompt.
            </p>
          </div>
        </div>
      ),
    },
    {
      title: "Choose Operating Mode",
      subtitle: "Online is default and recommended — switch anytime in Settings",
      icon: selectedMode === "online" ? Wifi : WifiOff,
      content: (
        <div className="space-y-3">
          <p className="text-[10px] leading-relaxed text-[var(--text-secondary)]">
            Pick how LunarQuest runs on this device. You can change this later under{" "}
            <strong className="text-[var(--text-primary)]">Settings → General → Connection Mode</strong>.
          </p>

          <div className="grid gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedMode("online")}
              className={`w-full rounded-[var(--control-radius)] border p-3 text-left transition-colors ${
                selectedMode === "online"
                  ? "border-[var(--text-primary)] bg-[var(--surface-raised)]"
                  : "border-[var(--border-subtle)] bg-[var(--surface-sunken)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--text-primary)]">
                  <Wifi className="h-3.5 w-3.5" />
                  <span>Online Mode</span>
                </div>
                <span className="rounded border border-[var(--border-strong)] px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider text-[var(--text-primary)]">
                  Default · Recommended
                </span>
              </div>
              <p className="mt-1.5 text-[9.5px] leading-relaxed text-[var(--text-secondary)]">
                Connects to LunarQuest&apos;s Cloudflare edge while open to send anonymous security &amp;
                operational telemetry (salted device hash, Ed25519 signature, OS/version, 2-minute active
                presence pulse, and quest session metrics).
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[8.5px] text-[var(--text-tertiary)]">
                <li>+ Live quest catalog sync &amp; new quest alerts</li>
                <li>+ Signed automatic app updates &amp; patch fixes</li>
                <li>+ Security checks, ban protection &amp; cloud diagnostics</li>
                <li>+ Support Desk ticket submission &amp; live tracking</li>
              </ul>
            </button>

            <button
              type="button"
              onClick={() => setSelectedMode("offline")}
              className={`w-full rounded-[var(--control-radius)] border p-3 text-left transition-colors ${
                selectedMode === "offline"
                  ? "border-[var(--text-primary)] bg-[var(--surface-raised)]"
                  : "border-[var(--border-subtle)] bg-[var(--surface-sunken)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--text-primary)]">
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Offline Mode</span>
                </div>
                <span className="font-mono text-[8px] uppercase tracking-wider text-[var(--text-tertiary)]">
                  Local-only variant
                </span>
              </div>
              <p className="mt-1.5 text-[9.5px] leading-relaxed text-[var(--text-secondary)]">
                Runs strictly on your device with zero outbound connections to LunarQuest servers.
                Local quest emulation, custom games, LARP Studio, and local history stay available.
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[8.5px] text-[var(--text-tertiary)]">
                <li>− Disables telemetry, presence heartbeats &amp; security sync</li>
                <li>− Disables live quest catalog sync &amp; remote config</li>
                <li>− Disables automatic updates &amp; Support Desk tickets</li>
              </ul>
            </button>
          </div>
        </div>
      ),
    },
  ];

  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;
  const canProceed =
    agreeTosRisk && agreeEula && agreePrivacy && agreeAge && agreeDisclaimer;
  const StepIcon = steps[currentStep].icon;

  const handleNext = async () => {
    if (!canProceed) return;
    if (!isLastStep) {
      setCurrentStep((step) => step + 1);
      return;
    }

    setConnectionMode(selectedMode, true);
    if (selectedMode === "online") {
      void sendTelemetryHeartbeat();
    }

    const acceptedAt = new Date().toISOString();
    localStorage.setItem("lunarquest_eula_accepted_v1", "true");
    localStorage.setItem("lunarquest_eula_accepted_timestamp", acceptedAt);
    localStorage.setItem("lunarquest_tos_risk_accepted_v1", "true");
    localStorage.setItem("lunarquest_tos_risk_accepted_timestamp", acceptedAt);
    localStorage.setItem("lunarquest_privacy_accepted_v1", "true");
    localStorage.setItem("lunarquest_privacy_accepted_timestamp", acceptedAt);
    localStorage.setItem("lunarquest_age_eligible_v1", "true");
    localStorage.setItem("lunarquest_policy_version", ONBOARDING_POLICY_VERSION);
    localStorage.setItem("lunarquest_onboarding_completed", "true");
    invoke("save_onboarding_accepted", { accepted: true }).catch(() => undefined);
    invoke("get_app_settings")
      .then((current) => {
        if (current) {
          return invoke("save_app_settings", {
            settings: {
              ...(current as Record<string, unknown>),
              onboardingAccepted: true,
              connectionMode: selectedMode,
            },
          });
        }
        return undefined;
      })
      .catch(() => undefined);
    setHasPreviouslyAccepted(true);
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && hasPreviouslyAccepted) onClose();
      }}
      title={steps[currentStep].title}
      description={steps[currentStep].subtitle}
      icon={<StepIcon className="h-4 w-4" />}
      size="sm"
      dismissible={hasPreviouslyAccepted}
      footer={
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            {steps.map((_, index) => (
              <button
                key={index}
                type="button"
                aria-label={`Open onboarding step ${index + 1}`}
                aria-current={index === currentStep ? "step" : undefined}
                onClick={() => {
                  if (!agreeTosRisk && index > 0) return;
                  setCurrentStep(index);
                }}
                className={`h-1.5 rounded-full transition-[width,background-color] ${
                  index === currentStep
                    ? "w-5 bg-[var(--text-primary)]"
                    : "w-1.5 bg-[var(--border-strong)] hover:bg-[var(--text-tertiary)]"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {currentStep > 0 && (
              <Button
                compact
                variant="ghost"
                icon={<ArrowLeft className="h-3.5 w-3.5" />}
                onClick={() => setCurrentStep((step) => Math.max(0, step - 1))}
              >
                Back
              </Button>
            )}
            <Button
              compact
              variant="ghost"
              icon={<Heart className="h-3.5 w-3.5" />}
              onClick={openKofi}
            >
              Support
            </Button>
            <Button
              variant="primary"
              disabled={!canProceed}
              trailingIcon={<ArrowRight className="h-3.5 w-3.5" />}
              onClick={handleNext}
            >
              {isLastStep ? "Accept and enter" : "Continue"}
            </Button>
          </div>
        </div>
      }
    >
      <div key={currentStep} className="panel-enter">
        {steps[currentStep].content}
      </div>
    </Dialog>
  );
};
