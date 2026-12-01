import {
  Bell,
  Building2,
  // EyeOff,
  // LockKeyhole,
  ShieldCheck,
  Trash2,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type Section = {
  slug: string;
  label: string;
  icon: LucideIcon;
  group: "Account" | "Privacy & Security";
};

export const SECTIONS: Section[] = [
  {
    slug: "edit-profile",
    label: "Edit Profile",
    icon: UserRound,
    group: "Account",
  },
  {
    slug: "dating-preferences",
    label: "Dating Preferences",
    icon: UsersRound,
    group: "Account",
  },
  {
    slug: "notifications",
    label: "Notifications",
    icon: Bell,
    group: "Account",
  },
  {
    slug: "workplace-privacy",
    label: "Workplace & Privacy",
    icon: Building2,
    group: "Privacy & Security",
  },
  // Same-company exclusion is always on (shown under Workplace & Privacy)
  // { slug: "hide-from-colleagues", label: "Hide From Colleagues", icon: EyeOff, group: "Privacy & Security" },
  {
    slug: "change-password",
    label: "Change Password",
    icon: ShieldCheck,
    group: "Privacy & Security",
  },
  // { slug: "two-factor", label: "Turn On 2FA", icon: LockKeyhole, group: "Privacy & Security" },
];

export const DELETE_ICON = Trash2;
