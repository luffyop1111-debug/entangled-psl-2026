export const PSL_MAIN_LOGO = "/logos/psl-main.png";

export const TEAM_BRANDING = {
  "Lahore Qalandars": {
    mark: "LQ",
    accent: "#ef4444",
    logo: "/logos/lahore-qalandars.png",
  },
  "Hyderabad Kingsmen": {
    mark: "HK",
    accent: "#39FF14",
    logo: "/logos/hyderabad-kingsmen.png",
  },
  "Rawalpindi Pindiz": {
    mark: "RP",
    accent: "#FF5F1F",
    logo: "/logos/rawalpindi-pindiz.png",
  },
  "Islamabad United": {
    mark: "IU",
    accent: "#f59e0b",
    logo: "/logos/islamabad-united.png",
  },
  "Karachi Kings": {
    mark: "KK",
    accent: "#60a5fa",
    logo: "/logos/karachi-kings.png",
  },
  "Multan Sultans": {
    mark: "MS",
    accent: "#06b6d4",
    logo: "/logos/multan-sultans.png",
  },
  "Peshawar Zalmi": {
    mark: "PZ",
    accent: "#eab308",
    logo: "/logos/peshawar-zalmi.png",
  },
  "Quetta Gladiators": {
    mark: "QG",
    accent: "#a855f7",
    logo: "/logos/quetta-gladiators.png",
  },
};

export const TEAM_LOGOS = Object.entries(TEAM_BRANDING).map(([name, value]) => ({
  name,
  ...value,
}));

export function getTeamBranding(teamName) {
  return TEAM_BRANDING[teamName] || null;
}