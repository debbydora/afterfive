"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, http, withOneToast } from "./client";

/* ---------- Types ---------- */

export type Gender = "man" | "woman";
export type PhotoKind = "portrait" | "fullBody" | "other";

export type Photo = {
  id: string;
  kind: PhotoKind;
  reviewStatus: "pending" | "approved" | "rejected" | (string & {});
  position: number;
  isPrimary: boolean;
  url: string | null;
  rejectionCode: string | null;
  rejectionMessage: string | null;
};

export type OnboardingStatus = {
  personalDetailsComplete: boolean;
  genderComplete: boolean;
  employmentComplete: boolean;
  workEmailProvided: boolean;
  workEmailVerified: boolean;
  preferencesComplete: boolean;
  locationComplete: boolean;
  photosComplete: boolean;
  onboardingComplete: boolean;
  /** e.g. "personal_details", "gender", "employment", "work_email", … */
  nextStep: string | null;
  missingRequirements: string[];
};

export type PersonalDetails = {
  firstName: string;
  lastName: string;
  /** yyyy-mm-dd */
  dateOfBirth: string;
};

export type Employment = {
  jobTitle: string;
  companyId: string;
  industryId: string;
  careerLevelId?: string | null;
  workEmail?: string | null;
};

export type DatingPreferences = {
  preferredGender: Gender;
  minimumAge: number;
  maximumAge: number;
  stateId: string;
  maximumDistanceKilometres?: number | null;
  preferredStateIds?: string[];
  preferredIndustryIds?: string[];
  preferredCareerLevelIds?: string[];
  relationshipIntentionIds?: string[];
  dateAvailabilityIds?: string[];
};

export type CompanyRequest = {
  id: string;
  companyName: string;
  emailDomain: string;
  status: "pending" | "approved" | "rejected" | string;
  companyId: string | null;
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

/* ---------- Requests ---------- */

export const onboardingApi = {
  status: () =>
    api.get<OnboardingStatus>("/onboarding/status", { silent: true }),
  personalDetails: (body: PersonalDetails) =>
    api.put<null>("/onboarding/personal-details", body),
  gender: (gender: Gender) => api.put<null>("/onboarding/gender", { gender }),
  employment: (body: Employment) =>
    api.put<null>("/onboarding/employment", body),
  workEmail: (workEmail: string) =>
    api.put<null>("/onboarding/work-email", { workEmail }),
  sendWorkEmailOtp: () => api.post<null>("/onboarding/work-email/otp", {}),
  verifyWorkEmail: (code: string) =>
    api.post<null>("/onboarding/work-email/verify", { code }),
  preferences: (body: DatingPreferences) =>
    api.put<null>("/onboarding/preferences", body),
  location: (body: { latitude: number; longitude: number }) =>
    api.put<null>("/onboarding/location", body),
  complete: () => api.post<null>("/onboarding/complete", {}),

  /** Photos (Swagger "Photos"): POST /me/photos multipart {Kind, File} → 202, queued for review */
  uploadPhoto: (file: File, kind: PhotoKind = "portrait") => {
    const form = new FormData();
    form.append("Kind", kind);
    form.append("File", file);
    return api.upload<Photo>("/me/photos", form);
  },
  /** GET /me/photos */
  photos: () => api.get<Photo[]>("/me/photos", { silent: true }),

  requestCompany: (body: { companyName: string; emailDomain: string }) =>
    api.post<string>("/company-requests", body),
  currentCompanyRequest: () =>
    http
      .get<{ data: CompanyRequest }>("/company-requests/current", {
        silent: true,
      })
      .then((r) => r.data.data)
      // 404 = no request yet
      .catch(() => null),
};

/* ---------- Status → screen ---------- */

export type OnboardingStep =
  | "about"
  | "work"
  | "verify"
  | "code"
  | "prefs"
  | "location"
  | "photo"
  | "finish";

/**
 * Which signup screen to show. Each status flag maps to one screen; the
 * first incomplete one (in signup order) wins:
 *   personalDetailsComplete / genderComplete → "You, beyond the job title"
 *   employmentComplete   → "Where do you work?"
 *   workEmailProvided    → "Verify your workplace"
 *   workEmailVerified    → "Check your work inbox" (OTP)
 *   preferencesComplete  → "Who will you log off for?"
 *   locationComplete     → location
 *
 * The photo upload isn't an onboarding flag – it comes right after personal
 * details and is tracked locally (`photoStep`).
 */
export function stepFromStatus(
  s: OnboardingStatus,
  photoDone = photoStep.done(),
): OnboardingStep {
  if (s.onboardingComplete) return "finish";
  if (!s.personalDetailsComplete || !s.genderComplete) return "about";
  if (!photoDone) return "photo";
  if (!s.employmentComplete) return "work";
  if (!s.workEmailProvided) return "verify";
  if (!s.workEmailVerified) return "code";
  if (!s.preferencesComplete) return "prefs";
  if (!s.locationComplete) return "location";
  return "finish";
}

/* ---------- Photo step (local) ---------- */

const PHOTO_KEY = "afterfive:photo-uploaded";

/** Remembers on this device that the signup photo was uploaded */
export const photoStep = {
  done: () => {
    try {
      return localStorage.getItem(PHOTO_KEY) === "1";
    } catch {
      return false;
    }
  },
  markDone: () => {
    try {
      localStorage.setItem(PHOTO_KEY, "1");
    } catch {}
  },
  reset: () => {
    try {
      localStorage.removeItem(PHOTO_KEY);
    } catch {}
  },
  /** Local flag first; otherwise ask GET /me/photos (e.g. new device) */
  async check() {
    if (this.done()) return true;
    const list = await onboardingApi.photos().catch(() => null);
    if (Array.isArray(list) && list.length > 0) {
      this.markDone();
      return true;
    }
    return false;
  },
};

/* ---------- Hooks ---------- */

export const onboardingKey = ["onboarding", "status"] as const;

/** Mutation that refreshes the onboarding status when it succeeds */
function useStep<TVars>(fn: (v: TVars) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: onboardingKey }),
  });
}

export const usePersonalDetails = () =>
  useStep((v: PersonalDetails & { gender: Gender }) => {
    const { gender, ...details } = v;
    // One "Continue" → one success toast (the personal details one)
    return withOneToast(
      async () => {
        await onboardingApi.personalDetails(details);
        await onboardingApi.gender(gender);
      },
      { use: "first" },
    );
  });

export const useEmployment = () => useStep(onboardingApi.employment);

/** Save the work email, then send the code to it */
export const useWorkEmail = () =>
  useStep((email: string) =>
    // One toast: the "code sent" one is what the user needs to know
    withOneToast(async () => {
      await onboardingApi.workEmail(email);
      await onboardingApi.sendWorkEmailOtp();
    }),
  );

export const useResendWorkEmailOtp = () =>
  useMutation({ mutationFn: onboardingApi.sendWorkEmailOtp });

export const useVerifyWorkEmail = () => useStep(onboardingApi.verifyWorkEmail);
export const usePreferences = () => useStep(onboardingApi.preferences);
export const useLocation = () => useStep(onboardingApi.location);
export const useUploadPhoto = () =>
  useStep(async (file: File) => {
    await onboardingApi.uploadPhoto(file);
    photoStep.markDone();
  });
export const useCompleteOnboarding = () => useStep(onboardingApi.complete);
export const useRequestCompany = () =>
  useMutation({ mutationFn: onboardingApi.requestCompany });
