// Everyday + tool-powered starter prompts shown identically on mobile and desktop
export const SUGGESTIONS = [
  "Summarize a topic simply",
  "Convert 10 km to miles",
  "GitHub stars for vercel/next.js",
  "What time is it in Tokyo?",
];

// Rotating casual subtitles displayed below the time-of-day heading
export const GREETING_SUBTITLES = [
  "How can I help you today?",
  "What's on your mind?",
  "Ready when you are.",
  "Ask anything, big or small.",
  "Let's get something done.",
  "Where should we start?",
];

const TIME_GREETINGS = {
  morning: [
    (name?: string) => (name ? `Good morning, ${name}` : "Good morning"),
    (name?: string) => (name ? `Rise and shine, ${name}` : "Rise and shine"),
    (name?: string) =>
      name ? `Fresh start today, ${name}` : "Fresh start today",
    (name?: string) =>
      name ? `Ready for today, ${name}?` : "Ready for today?",
  ],
  afternoon: [
    (name?: string) => (name ? `Good afternoon, ${name}` : "Good afternoon"),
    (name?: string) => (name ? `Hey there, ${name}` : "Hey there"),
    (name?: string) =>
      name ? `Hope your day's going well, ${name}` : "Hope your day's going well",
    (name?: string) => (name ? `What's next, ${name}?` : "What's next?"),
  ],
  evening: [
    (name?: string) => (name ? `Good evening, ${name}` : "Good evening"),
    (name?: string) => (name ? `Winding down, ${name}?` : "Winding down?"),
    (name?: string) =>
      name ? `Hey ${name}, welcome back` : "Welcome back",
    (name?: string) => (name ? `Evening, ${name}` : "Good evening"),
  ],
  night: [
    (name?: string) => (name ? `Working late, ${name}?` : "Working late?"),
    (name?: string) => (name ? `Up late, ${name}?` : "Up late?"),
    (name?: string) =>
      name ? `Late-night session, ${name}?` : "Late-night session?",
    (name?: string) => (name ? `Still at it, ${name}?` : "Still at it?"),
  ],
};

export type TimeBucket = keyof typeof TIME_GREETINGS;

export function getTimeBucket(): TimeBucket {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

export function getTimeGreeting(
  bucket: TimeBucket,
  name?: string | null,
  index = 0
): string {
  const firstName = name?.trim().split(/\s+/)[0];
  const options = TIME_GREETINGS[bucket];
  return options[index % options.length](firstName);
}

export function pickRandomSubtitle(): string {
  return GREETING_SUBTITLES[
    Math.floor(Math.random() * GREETING_SUBTITLES.length)
  ];
}

export function pickRandomGreetingIndex(): number {
  return Math.floor(Math.random() * 4);
}
