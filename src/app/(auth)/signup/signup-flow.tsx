"use client";

import clsx from "clsx";
import { Building2, Camera, Laugh, MapPin, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  AuthHeading,
  AuthShell,
  StepProgress,
} from "@/components/auth/auth-shell";
import {
  meetableFor,
  PreferencesForm,
  type Preferences,
} from "@/components/preferences-form";
import { Button } from "@/components/ui/button";
import {
  OtpInput,
  PasswordField,
  SelectField,
  TextField,
} from "@/components/ui/fields";
import { LoadingCard } from "@/components/ui/modal";
import { useRegister } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/errors";
import { profileApi, useMyProfile } from "@/lib/api/profile";
import {
  onboardingApi,
  stepFromStatus,
  photoStep,
  useCompleteOnboarding,
  useEmployment,
  useLocation,
  usePersonalDetails,
  usePreferences,
  useRequestCompany,
  useResendWorkEmailOtp,
  useUploadPhoto,
  useVerifyWorkEmail,
  useWorkEmail,
  type CompanyRequest,
  type Gender,
  type OnboardingStep,
} from "@/lib/api/onboarding";
import {
  idByName,
  useCompanySearch,
  useReference,
  type Company,
} from "@/lib/api/reference";
import { tokens } from "@/lib/api/tokens";
import {
  isEmail,
  liveConfirmError,
  livePasswordError,
  PASSWORD_HINT,
  passwordError,
} from "@/lib/auth";

type Step = "account" | Exclude<OnboardingStep, "finish">;

/** Signup order – the photo comes right after personal details */
const ORDER: Step[] = [
  "account",
  "about",
  "photo",
  "work",
  "verify",
  "code",
  "prefs",
  "location",
];

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
].map((m, i) => ({ value: String(i + 1), label: m }));
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 60 }, (_, i) => String(THIS_YEAR - 18 - i));
const GENDER: { value: Gender; label: string }[] = [
  { value: "man", label: "Male" },
  { value: "woman", label: "Female" },
];

type Errors = Record<string, string | undefined>;

const pad = (n: string) => n.padStart(2, "0");

/** Puts API field errors under the matching inputs (keys are camelCased) */
function fieldErrors(err: unknown, map: Record<string, string> = {}): Errors {
  if (!(err instanceof ApiError)) return {};
  return Object.fromEntries(
    Object.entries(err.fields).map(([k, v]) => [map[k] ?? k, v]),
  );
}

export function SignupFlow() {
  const router = useRouter();
  const [step, setStep] = useState<Step | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const headingRef = useRef<HTMLDivElement>(null);

  const [data, setData] = useState({
    email: "",
    password: "",
    confirm: "",
    firstName: "",
    lastName: "",
    gender: "",
    day: "",
    month: "",
    year: "",
    jobTitle: "",
    industryId: "",
    careerLevelId: "",
    workEmail: "",
    code: "",
  });
  const set = (k: keyof typeof data) => (v: string) =>
    setData((d) => ({ ...d, [k]: v }));
  const [company, setCompany] = useState<Company | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPending, setPhotoPending] = useState(false);

  const register = useRegister();
  const personal = usePersonalDetails();
  const employment = useEmployment();
  const workEmail = useWorkEmail();
  const resendOtp = useResendWorkEmailOtp();
  const verifyEmail = useVerifyWorkEmail();
  const preferences = usePreferences();
  const location = useLocation();
  const uploadPhoto = useUploadPhoto();
  const complete = useCompleteOnboarding();
  // Saved gender, for when the page was reloaded after "You, beyond…"
  const myGender = useMyProfile().data?.gender;

  const industries = useReference("industries");
  const careerLevels = useReference("career-levels");
  const states = useReference("states");

  /**
   * Ask the API where the user is and show that screen. Completed steps are
   * never shown again – the server decides what's next.
   */
  async function resume(label = "Please wait") {
    setBusyLabel(label);
    try {
      const status = await onboardingApi.status();
      const photoDone =
        status.personalDetailsComplete && status.genderComplete
          ? await photoStep.check()
          : false;
      const next = stepFromStatus(status, photoDone);
      if (next === "finish") return finish();
      go(next);
    } catch (err) {
      // Not signed in (or session gone) → start from account creation
      if (err instanceof ApiError && err.status === 401) go("account");
      else go(step ?? "account");
    } finally {
      setBusyLabel(null);
    }
  }

  async function finish() {
    setBusyLabel("Setting up your profile");
    try {
      await complete.mutateAsync();
      router.replace("/home");
    } catch {
      // Something is still missing – re-check where the user is
      const status = await onboardingApi.status().catch(() => null);
      const next = status ? stepFromStatus(status) : "location";
      go(next === "finish" ? "location" : next);
      setBusyLabel(null);
    }
  }

  // On open: signed in → jump to the API's nextStep; otherwise create account
  useEffect(() => {
    if (tokens.access || tokens.refresh) resume();
    else setStep("account");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clean up the old local draft from before the API integration
  useEffect(() => {
    try {
      localStorage.removeItem("afterfive:signup-draft");
    } catch {}
  }, []);

  // Move focus to the new step's heading for screen reader + keyboard users
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    headingRef.current?.querySelector("h1")?.focus();
  }, [step]);

  function go(s: Step) {
    setErrors({});
    setStep(s);
    window.scrollTo({ top: 0 });
  }

  function validate(e: FormEvent, checks: Errors, next: () => void) {
    e.preventDefault();
    const clean = Object.fromEntries(
      Object.entries(checks).filter(([, v]) => v),
    );
    setErrors(clean);
    if (!Object.keys(clean).length) next();
  }

  /* ---------- Step actions ---------- */

  function createAccount() {
    register.mutate(
      { email: data.email.trim(), password: data.password },
      {
        onSuccess: () => {
          // New account → its photo step hasn't been done on this device
          photoStep.reset();
          setData((d) => ({ ...d, password: "", confirm: "" }));
          resume();
        },
        onError: (err) => {
          if (err instanceof ApiError && err.status === 409)
            setErrors({ email: err.message });
          else setErrors(fieldErrors(err));
        },
      },
    );
  }

  function saveAbout() {
    personal.mutate(
      {
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        dateOfBirth: `${data.year}-${pad(data.month)}-${pad(data.day)}`,
        gender: data.gender as Gender,
      },
      {
        onSuccess: () => resume(),
        onError: (err) => setErrors(fieldErrors(err, { dateOfBirth: "dob" })),
      },
    );
  }

  function saveWork() {
    if (!company) return;
    employment.mutate(
      {
        jobTitle: data.jobTitle.trim(),
        companyId: company.id,
        industryId: data.industryId,
        careerLevelId: data.careerLevelId || null,
      },
      {
        onSuccess: () => resume(),
        onError: (err) => setErrors(fieldErrors(err, { companyId: "company" })),
      },
    );
  }

  function saveWorkEmail() {
    workEmail.mutate(data.workEmail.trim(), {
      onSuccess: () => resume(),
      onError: (err) => setErrors(fieldErrors(err)),
    });
  }

  function verifyCode() {
    verifyEmail.mutate(data.code, {
      onSuccess: () => resume(),
      onError: (err) => {
        set("code")("");
        setErrors({ code: fieldErrors(err).code ?? err.message });
      },
    });
  }

  function savePrefs(p: Preferences) {
    const stateId = idByName(states.data, p.state);
    preferences.mutate(
      {
        preferredGender: p.interestedIn === "Men" ? "man" : "woman",
        minimumAge: Number(p.min),
        maximumAge: Number(p.max),
        stateId: stateId!,
        preferredIndustryIds: p.industries
          .map((n) => idByName(industries.data, n))
          .filter((x): x is string => !!x),
      },
      { onSuccess: () => resume() },
    );
  }

  function shareLocation() {
    if (!navigator.geolocation) {
      return setErrors({
        location: "Your browser doesn’t support location access.",
      });
    }
    setErrors({});
    setBusyLabel("Getting your location");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        location.mutate(
          { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
          {
            onSuccess: () => resume(),
            onSettled: () => setBusyLabel(null),
          },
        );
      },
      (err) => {
        setBusyLabel(null);
        setErrors({
          location:
            err.code === err.PERMISSION_DENIED
              ? "Location access was blocked. Allow it in your browser settings and try again."
              : "We couldn’t get your location. Please try again.",
        });
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 },
    );
  }

  function savePhoto() {
    if (!photo) return;
    uploadPhoto.mutate(photo, {
      onSuccess: () => {
        setPhoto(null);
        setPhotoPending(false);
        resume();
      },
      onError: (err) =>
        setErrors({ photo: fieldErrors(err).file ?? err.message }),
    });
  }

  /* ---------- Screens ---------- */

  const progress = step ? ORDER.indexOf(step) + 1 : 1;
  const header = (title: string, subtitle: string) => (
    <Header
      step={progress}
      title={title}
      subtitle={subtitle}
      refEl={headingRef}
    />
  );

  /** A photo was already uploaded (e.g. the user came back to that step) */
  const hasPhoto = step === "photo" && photoStep.done();
  /** Signed in = the account exists (we're past "Create your account") */
  const accountCreated = !!(tokens.access || tokens.refresh);
  const pending =
    register.isPending ||
    personal.isPending ||
    employment.isPending ||
    workEmail.isPending ||
    verifyEmail.isPending ||
    preferences.isPending ||
    location.isPending ||
    uploadPhoto.isPending;

  let body: ReactNode;
  if (!step || busyLabel || pending) {
    body = (
      <LoadingCard
        label={busyLabel ?? "Please wait"}
        className="min-h-[60dvh] lg:min-h-160"
      />
    );
  } else if (step === "account" && accountCreated) {
    // Came back here from the next step: the account already exists, so
    // show it and move on – registering again would fail
    body = (
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          go("about");
        }}
      >
        {header("Create your account", "Make time for life beyond the 9-to-5.")}
        <div className="mt-8 space-y-8">
          <TextField
            label="Personal email"
            type="email"
            readOnly
            value={data.email}
            placeholder="Loading…"
            hint="Your account is set up with this email. You’ll use it to log in."
            className="text-muted"
          />
        </div>
        <Button type="submit" block className="mt-10">
          Continue
        </Button>
      </form>
    );
  } else if (step === "account") {
    body = (
      <form
        noValidate
        onSubmit={(e) =>
          validate(
            e,
            {
              email: isEmail(data.email)
                ? undefined
                : "Enter a valid email address",
              password: passwordError(data.password),
              confirm:
                data.confirm === data.password && data.confirm
                  ? undefined
                  : "Passwords don’t match",
            },
            createAccount,
          )
        }
      >
        {header("Create your account", "Make time for life beyond the 9-to-5.")}
        <div className="mt-8 space-y-8">
          <TextField
            label="Personal email"
            type="email"
            autoComplete="email"
            placeholder="your personal mail"
            required
            value={data.email}
            onChange={(e) => set("email")(e.target.value)}
            error={errors.email}
          />
          <PasswordField
            label="Password"
            autoComplete="new-password"
            required
            hint={PASSWORD_HINT}
            value={data.password}
            onChange={(e) => {
              set("password")(e.target.value);
              setErrors((er) => ({ ...er, password: undefined }));
            }}
            // Checked as you type; submit/API errors until the next edit
            error={livePasswordError(data.password) ?? errors.password}
          />
          <PasswordField
            label="Confirm Password"
            autoComplete="new-password"
            required
            value={data.confirm}
            onChange={(e) => {
              set("confirm")(e.target.value);
              setErrors((er) => ({ ...er, confirm: undefined }));
            }}
            error={
              liveConfirmError(data.password, data.confirm) ?? errors.confirm
            }
          />
        </div>
        <Button type="submit" block className="mt-10">
          Continue
        </Button>
        <p className="mt-8 text-center text-sm font-semibold">
          Already have an account?{" "}
          <Link href="/login" className="ml-1 text-brand hover:underline">
            Log in
          </Link>
        </p>
        <p className="mt-12 text-center text-[10px] text-muted">
          By continuing, you agree to Afterfive{" "}
          <Link
            href="/terms"
            className="font-semibold text-brand underline-offset-2 hover:underline"
          >
            Terms and Conditions
          </Link>{" "}
          and{" "}
          <Link
            href="/privacy"
            className="font-semibold text-brand underline-offset-2 hover:underline"
          >
            Privacy Policy.
          </Link>
        </p>
      </form>
    );
  } else if (step === "about") {
    body = (
      <form
        noValidate
        onSubmit={(e) =>
          validate(
            e,
            {
              firstName: data.firstName.trim()
                ? undefined
                : "First name is required",
              lastName: data.lastName.trim()
                ? undefined
                : "Last name is required",
              gender: data.gender ? undefined : "Select your gender",
              dob:
                data.day && data.month && data.year
                  ? undefined
                  : "Select your full date of birth",
            },
            saveAbout,
          )
        }
      >
        {header(
          "You, beyond the job title",
          "Your first name and age shows on your profile",
        )}
        <div className="mt-8 space-y-8">
          <TextField
            label="First Name"
            autoComplete="given-name"
            placeholder="e.g. Gina"
            required
            value={data.firstName}
            onChange={(e) => set("firstName")(e.target.value)}
            error={errors.firstName}
          />
          <TextField
            label="Last Name"
            autoComplete="family-name"
            placeholder="e.g. Apkan"
            required
            value={data.lastName}
            onChange={(e) => set("lastName")(e.target.value)}
            error={errors.lastName}
          />
          <SelectField
            label="Gender"
            required
            options={GENDER}
            value={data.gender}
            onChange={(e) => set("gender")(e.target.value)}
            error={errors.gender}
          />
          <fieldset>
            <legend className="mb-6 text-sm text-ink">
              Date of birth
              <span className="text-brand" aria-hidden="true">
                {" "}
                *
              </span>
            </legend>
            <div className="grid grid-cols-3 gap-4">
              <SelectField
                label="Date"
                required
                options={DAYS}
                value={data.day}
                onChange={(e) => set("day")(e.target.value)}
                autoComplete="bday-day"
              />
              <SelectField
                label="Month"
                required
                options={MONTHS}
                value={data.month}
                onChange={(e) => set("month")(e.target.value)}
                autoComplete="bday-month"
              />
              <SelectField
                label="Year"
                required
                options={YEARS}
                value={data.year}
                onChange={(e) => set("year")(e.target.value)}
                autoComplete="bday-year"
              />
            </div>
            {errors.dob && (
              <p role="alert" className="mt-1.5 px-4 text-xs text-[#b42318]">
                {errors.dob}
              </p>
            )}
          </fieldset>
        </div>
        <Button type="submit" block className="mt-10">
          Continue
        </Button>
      </form>
    );
  } else if (step === "work") {
    body = (
      <form
        noValidate
        onSubmit={(e) =>
          validate(
            e,
            {
              jobTitle: data.jobTitle.trim()
                ? undefined
                : "Job title is required",
              company: company ? undefined : "Select your company",
              industryId: data.industryId ? undefined : "Select your industry",
            },
            saveWork,
          )
        }
      >
        {header("Where do you work?", "Meet people who understand the 9-to-5.")}
        <div className="mt-8 space-y-8">
          <TextField
            label="Job Title"
            autoComplete="organization-title"
            placeholder="e.g. Financial Analyst"
            required
            value={data.jobTitle}
            onChange={(e) => set("jobTitle")(e.target.value)}
            error={errors.jobTitle}
          />
          <CompanyPicker
            value={company}
            onChange={(c) => {
              setCompany(c);
              setErrors((er) => ({ ...er, company: undefined }));
            }}
            error={errors.company}
          />
          <SelectField
            label="Industry"
            required
            options={(industries.data ?? []).map((o) => ({
              value: o.id,
              label: o.name,
            }))}
            value={data.industryId}
            onChange={(e) => set("industryId")(e.target.value)}
            error={errors.industryId}
          />
          <SelectField
            label="Career level"
            options={(careerLevels.data ?? []).map((o) => ({
              value: o.id,
              label: o.name,
            }))}
            value={data.careerLevelId}
            onChange={(e) => set("careerLevelId")(e.target.value)}
            error={errors.careerLevelId}
          />
        </div>
        <Button type="submit" block className="mt-10">
          Continue
        </Button>
      </form>
    );
  } else if (step === "verify") {
    body = (
      <form
        noValidate
        onSubmit={(e) =>
          validate(
            e,
            {
              workEmail: isEmail(data.workEmail)
                ? undefined
                : "Enter a valid work email",
            },
            saveWorkEmail,
          )
        }
      >
        {header(
          "Verify your workplace",
          "Use your company email. Your employer won’t see your profile.",
        )}
        <TextField
          className="mt-8"
          label="Work email"
          type="email"
          autoComplete="work email"
          placeholder="Your work email"
          required
          value={data.workEmail}
          onChange={(e) => set("workEmail")(e.target.value)}
          error={errors.workEmail}
        />
        <Button type="submit" block className="mt-10">
          Send code
        </Button>
      </form>
    );
  } else if (step === "code") {
    body = (
      <form
        noValidate
        onSubmit={(e) =>
          validate(
            e,
            {
              code:
                data.code.length === 6 ? undefined : "Enter the six digit code",
            },
            verifyCode,
          )
        }
      >
        {header(
          "Check your work inbox",
          "Enter the 6-digit code sent to your work email.",
        )}
        <div className="mt-8">
          <OtpInput value={data.code} onChange={set("code")} />
          {errors.code && (
            <p role="alert" className="mt-2 text-xs text-[#b42318]">
              {errors.code}
            </p>
          )}
        </div>
        <Button type="submit" block className="mt-10">
          Verify code
        </Button>
        <p className="mt-6 text-center text-sm text-muted">
          Didn&apos;t get it?{" "}
          <button
            type="button"
            disabled={resendOtp.isPending}
            className="font-medium text-brand hover:underline disabled:opacity-50"
            onClick={() => {
              set("code")("");
              resendOtp.mutate();
            }}
          >
            Resend code
          </button>
          {" · "}
          <button
            type="button"
            className="font-medium text-brand hover:underline"
            onClick={() => go("verify")}
          >
            Change email
          </button>
        </p>
      </form>
    );
  } else if (step === "prefs") {
    body = (
      <PreferencesForm
        submitLabel="Continue"
        // Only the opposite of the gender chosen on "You, beyond the job title"
        only={meetableFor(data.gender || myGender)}
        stateOptions={states.data?.map((s) => s.name)}
        validate={(p) => ({
          interestedIn: p.interestedIn
            ? undefined
            : "Choose who you’d like to meet",
          min: p.min ? undefined : "Required",
          max: p.max ? undefined : "Required",
          state: p.state ? undefined : "Select your state",
        })}
        header={header(
          "Who will you log off for?",
          "Choose who you’d like to meet. Edit these anytime.",
        )}
        onSubmit={savePrefs}
      />
    );
  } else if (step === "location") {
    body = (
      <div>
        {header(
          "Find people near you",
          "We use your location for distance matching. It’s never shown to anyone.",
        )}
        <div className="mx-auto mt-10 grid size-40 place-items-center rounded-full bg-brand-soft text-brand">
          <MapPin className="size-14" strokeWidth={1.4} aria-hidden />
        </div>
        {errors.location && (
          <p role="alert" className="mt-6 text-center text-xs text-[#b42318]">
            {errors.location}
          </p>
        )}
        <Button block className="mt-10" onClick={shareLocation}>
          Allow location access
        </Button>
      </div>
    );
  } else {
    body = (
      <form
        noValidate
        onSubmit={(e) =>
          validate(
            e,
            {
              photo:
                photo || hasPhoto ? undefined : "Upload a picture to continue",
            },
            // Came back with a photo already uploaded → just carry on
            photo ? savePhoto : () => resume(),
          )
        }
      >
        {header("Upload your picture", "Select your best")}
        {hasPhoto && !photo && !photoPending && (
          <p className="mt-6 rounded-2xl bg-brand-soft px-4 py-3 text-center text-sm">
            You’ve already uploaded a picture. Continue, or choose another one
            to add it.
          </p>
        )}
        {photoPending && !photo && (
          <p className="mt-6 rounded-2xl bg-brand-soft px-4 py-3 text-center text-sm">
            Your photo is being reviewed. We’ll let you in once it’s approved —
            you can also upload another one.
          </p>
        )}
        <PhotoPicker
          value={photo}
          onChange={(f) => {
            setPhoto(f);
            setErrors((er) => ({ ...er, photo: undefined }));
          }}
          onError={(msg) => setErrors((er) => ({ ...er, photo: msg }))}
          error={errors.photo}
        />
        <div className="mt-10 flex gap-4">
          {photo ? (
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setPhoto(null)}
            >
              Clear Upload
            </Button>
          ) : (
            photoPending && (
              <Button variant="outline" className="flex-1" onClick={finish}>
                Check again
              </Button>
            )
          )}
          <Button type="submit" className="flex-1">
            Submit
          </Button>
        </div>
      </form>
    );
  }

  // Back = the previous step, as in the design (mobile: dark header; web: top
  // of the card). Each step re-saves with a PUT, so answers can be changed.
  // "Create your account" shows the existing account instead of registering
  // again; "Who will you log off for?" skips the already-verified work-email
  // screens. Continue always asks the server what's next, so after changing
  // an earlier step the user lands back on the first unfinished one.
  const BACK: Partial<Record<Step, () => void>> = {
    account: () => router.push("/"),
    about: () => {
      go("account");
      // After a reload the typed email is gone – show the account's own
      if (!data.email)
        profileApi
          .me()
          .then((p) => p?.email && set("email")(p.email))
          .catch(() => {});
    },
    photo: () => go("about"),
    work: () => go("photo"),
    verify: () => go("work"),
    code: () => go("verify"),
    // The work email is verified by now, so skip its two screens
    prefs: () => go("work"),
    location: () => go("prefs"),
  };
  const onBack = step ? BACK[step] : undefined;

  return (
    <AuthShell
      onBack={onBack}
      hideBack={!onBack || !!busyLabel || pending}
      // Web design: no back on the first screen (it has "Log in" instead)
      hideBackDesktop={step === "account"}
    >
      {body}
    </AuthShell>
  );
}

/* ---------- Company search ---------- */

function CompanyPicker({
  value,
  onChange,
  error,
}: {
  value: Company | null;
  onChange: (c: Company | null) => void;
  error?: string;
}) {
  const [query, setQuery] = useState(value?.name ?? "");
  const [open, setOpen] = useState(false);
  // Calls /reference-data/companies once the field is focused, then as you type
  const [touched, setTouched] = useState(false);
  const search = useCompanySearch(query, touched);
  const results = useMemo(() => search.data ?? [], [search.data]);
  const [requesting, setRequesting] = useState(false);
  const [request, setRequest] = useState<CompanyRequest | null>(null);

  useEffect(() => {
    onboardingApi.currentCompanyRequest().then(setRequest);
  }, []);

  const listId = useId();
  const [active, setActive] = useState(-1);
  const showList = open && !value;
  const pick = (c: Company) => {
    onChange(c);
    setQuery(c.name);
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className="relative">
      <div className="relative">
        <TextField
          label="Company"
          placeholder="Search for your company"
          required
          autoComplete="off"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            showList && active >= 0 ? `${listId}-${active}` : undefined
          }
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(-1);
            if (value) onChange(null);
          }}
          onFocus={() => {
            setTouched(true);
            setOpen(true);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          // Arrow keys move through the results, Enter picks, Escape closes
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              if (!results.length) return;
              const by = e.key === "ArrowDown" ? 1 : -1;
              setActive((i) => (i + by + results.length) % results.length);
            } else if (e.key === "Enter" && showList && results[active]) {
              e.preventDefault();
              pick(results[active]);
            } else if (e.key === "Escape" && showList) {
              e.preventDefault();
              setOpen(false);
            }
          }}
          error={error}
        />
        <Search
          className="pointer-events-none absolute top-4 right-4 size-5 text-muted"
          aria-hidden
        />
      </div>

      {showList && (
        <div className="absolute inset-x-0 top-16 z-20 max-h-64 overflow-y-auto rounded-3xl border border-fill bg-white p-2 shadow-[0_12px_32px_rgba(16,24,40,0.12)]">
          <ul id={listId} role="listbox" aria-label="Companies">
            {results.map((c, i) => (
              <li
                key={c.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(c)}
                onMouseEnter={() => setActive(i)}
                className={clsx(
                  "flex w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm",
                  i === active ? "bg-fill" : "hover:bg-fill",
                )}
              >
                <Building2 className="size-4 text-muted" aria-hidden />
                {c.name}
              </li>
            ))}
          </ul>
          <div aria-live="polite">
            {search.isFetching && (
              <p className="px-4 py-3 text-sm text-muted">Searching…</p>
            )}
            {!search.isFetching && results.length === 0 && (
              <p className="px-4 py-3 text-sm">
                {query.trim()
                  ? `No match for “${query.trim()}”. `
                  : "No companies found. "}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setRequesting(true);
                    setOpen(false);
                  }}
                  className="font-medium text-brand hover:underline"
                >
                  Request to add it
                </button>
              </p>
            )}
          </div>
        </div>
      )}

      {request && request.status === "pending" && !value && (
        <p className="mt-3 rounded-2xl bg-brand-soft px-4 py-3 text-xs">
          Your request to add <strong>{request.companyName}</strong> is being
          reviewed. You can continue once it’s approved.
        </p>
      )}

      {requesting && (
        <CompanyRequestForm
          initialName={query.trim()}
          onDone={(r) => {
            setRequest(r);
            setRequesting(false);
          }}
          onCancel={() => setRequesting(false)}
        />
      )}
    </div>
  );
}

function CompanyRequestForm({
  initialName,
  onDone,
  onCancel,
}: {
  initialName: string;
  onDone: (r: CompanyRequest | null) => void;
  onCancel: () => void;
}) {
  const requestCompany = useRequestCompany();
  const [name, setName] = useState(initialName);
  const [domain, setDomain] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  function submit() {
    const d = domain.trim().replace(/^@/, "").toLowerCase();
    const next = {
      companyName: name.trim() ? undefined : "Enter the company name",
      emailDomain: /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)
        ? undefined
        : "e.g. finabank.com",
    };
    setErrors(next);
    if (next.companyName || next.emailDomain) return;
    requestCompany.mutate(
      { companyName: name.trim(), emailDomain: d },
      {
        onSuccess: async () =>
          onDone(await onboardingApi.currentCompanyRequest()),
        onError: (err) => setErrors(fieldErrors(err)),
      },
    );
  }

  // Not a <form>: it sits inside the work form
  return (
    <div className="mt-4 space-y-6 rounded-3xl border border-fill p-4">
      <p className="text-sm font-semibold">Request your company</p>
      <TextField
        label="Company name"
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={errors.companyName}
      />
      <TextField
        label="Work email domain"
        placeholder="e.g. finabank.com"
        required
        value={domain}
        onChange={(e) => setDomain(e.target.value)}
        error={errors.emailDomain}
      />
      <div className="flex gap-3">
        <Button variant="outline" className="flex-1" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          className="flex-1"
          onClick={submit}
          disabled={requestCompany.isPending}
        >
          Send request
        </Button>
      </div>
    </div>
  );
}

/* ---------- Photo ---------- */

function PhotoPicker({
  value,
  onChange,
  onError,
  error,
}: {
  value: File | null;
  onChange: (file: File) => void;
  onError: (msg: string) => void;
  error?: string;
}) {
  const [preview, setPreview] = useState<string>();
  const touch = useTouchScreen();

  useEffect(() => {
    if (!value) return setPreview(undefined);
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  function pick(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return onError("Choose an image file");
    // The API needs at least 600×600
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (img.width < 600 || img.height < 600)
        onError("Choose a picture at least 600 × 600 pixels");
      else onChange(file);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      onError("We couldn’t read that image. Try another one.");
    };
    img.src = url;
  }

  return (
    <div className="mt-10">
      <label
        className={clsx(
          "relative mx-auto grid aspect-square w-full max-w-62.5 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-brand transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
          preview ? "bg-transparent" : "bg-brand-soft hover:bg-brand-tint/50",
        )}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files[0]);
        }}
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={preview ? "Change picture" : "Upload picture"}
          aria-invalid={!!error}
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="Your selection"
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <span className="flex flex-col items-center gap-2 text-brand">
            <Laugh className="size-7" strokeWidth={1.6} aria-hidden />
            <span className="text-sm font-semibold">Upload here</span>
          </span>
        )}
      </label>
      {/* Phones/tablets: open the FRONT camera directly. (The circle above
          shows the phone's own menu, where the site can't pick the camera.) */}
      {touch && (
        <label className="mx-auto mt-4 flex w-fit cursor-pointer items-center gap-2 rounded-full bg-brand-soft px-4 py-2 text-sm font-semibold text-brand transition-colors hover:bg-brand-tint/50 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
          <Camera className="size-4" aria-hidden />
          Take a selfie
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="user"
            className="sr-only"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="mt-2 text-center text-xs text-[#b42318]">
          {error}
        </p>
      )}
    </div>
  );
}

const noopSubscribe = () => () => {};
/** Touch screen (phone/tablet), where a camera button makes sense */
function useTouchScreen() {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.matchMedia("(pointer: coarse)").matches,
    () => false,
  );
}

function Header({
  step,
  title,
  subtitle,
  refEl,
}: {
  step: number;
  title: string;
  subtitle: string;
  refEl: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div ref={refEl} className="space-y-2">
      <StepProgress step={step} total={ORDER.length} />
      <AuthHeading title={title} subtitle={subtitle} />
    </div>
  );
}
