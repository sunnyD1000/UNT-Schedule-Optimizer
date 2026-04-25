const nameSuffixes = /\b(jr\.?|sr\.?|ii|iii|iv|v|vi|ph\.?d\.?|m\.?d\.?|esq\.?)\b/gi;

const nicknameMap: Record<string, string[]> = {
  bill: ["william"],
  will: ["william"],
  william: ["bill", "will", "willy"],
  bob: ["robert"],
  rob: ["robert"],
  robert: ["bob", "rob", "bobby", "robbie"],
  jim: ["james"],
  jimmy: ["james"],
  james: ["jim", "jimmy", "jamie"],
  mike: ["michael"],
  michael: ["mike", "mikey"],
  dick: ["richard"],
  rick: ["richard"],
  rich: ["richard"],
  richard: ["dick", "rick", "rich"],
  joe: ["joseph"],
  joseph: ["joe", "joey"],
  tom: ["thomas"],
  thomas: ["tom", "tommy"],
  dan: ["daniel"],
  daniel: ["dan", "danny"],
  dave: ["david"],
  david: ["dave"],
  steve: ["stephen", "steven"],
  stephen: ["steve"],
  steven: ["steve"],
  chris: ["christopher", "christian"],
  christopher: ["chris"],
  christian: ["chris"],
  pat: ["patrick", "patricia"],
  patrick: ["pat"],
  patricia: ["pat", "patty", "trish"],
  alex: ["alexander", "alexandra"],
  alexander: ["alex"],
  alexandra: ["alex"],
  sam: ["samuel", "samantha"],
  samuel: ["sam"],
  samantha: ["sam"],
  liz: ["elizabeth"],
  beth: ["elizabeth"],
  elizabeth: ["liz", "beth", "betty"],
  kate: ["katherine", "catherine"],
  katherine: ["kate", "kathy", "katie"],
  catherine: ["kate", "cathy", "katie"],
  jen: ["jennifer"],
  jennifer: ["jen", "jenny"],
  sue: ["susan"],
  susan: ["sue", "susie"],
  nick: ["nicholas"],
  nicholas: ["nick"],
  matt: ["matthew"],
  matthew: ["matt"],
  greg: ["gregory"],
  gregory: ["greg"],
  jeff: ["jeffrey"],
  jeffrey: ["jeff"],
  larry: ["lawrence"],
  lawrence: ["larry"],
  charlie: ["charles"],
  charles: ["charlie", "chuck"],
  chuck: ["charles"],
  al: ["albert", "alan", "allen"],
  albert: ["al"],
  alan: ["al"],
  allen: ["al"],
  don: ["donald"],
  donald: ["don", "donny"],
  ron: ["ronald"],
  ronald: ["ron", "ronnie"],
  jon: ["jonathan"],
  jonathan: ["jon"],
  ben: ["benjamin"],
  benjamin: ["ben"],
  ken: ["kenneth"],
  kenneth: ["ken", "kenny"],
  ray: ["raymond"],
  raymond: ["ray"],
  fred: ["frederick"],
  frederick: ["fred", "freddy"],
  jerry: ["gerald", "jerome"],
  gerald: ["jerry"],
  jerome: ["jerry"],
  tim: ["timothy"],
  timothy: ["tim", "timmy"],
  phil: ["phillip", "philip"],
  phillip: ["phil"],
  philip: ["phil"],
  andy: ["andrew"],
  andrew: ["andy", "drew"],
  drew: ["andrew"],
  doug: ["douglas"],
  douglas: ["doug"],
  hank: ["henry"],
  henry: ["hank", "harry"],
  harry: ["henry", "harold"],
  harold: ["harry", "hal"],
  peggy: ["margaret"],
  maggie: ["margaret"],
  margaret: ["peggy", "maggie", "meg"]
};

export type InstructorNameParts = {
  displayName: string;
  firstName: string;
  lastName: string;
  normalizedName: string;
};

export const cleanNameToken = (value: string): string =>
  value
    .replace(nameSuffixes, "")
    .replace(/[^a-zA-Z\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

export const normalizeInstructorName = (value: string): string =>
  cleanNameToken(value).replace(/\s+/g, " ");

export const primaryFirstName = (value: string): string =>
  cleanNameToken(value).split(/\s+/)[0] ?? "";

export const firstNameAliases = (value: string): string[] =>
  nicknameMap[primaryFirstName(value)] ?? [];

export const firstNamesMatch = (a: string, b: string): boolean => {
  const first = primaryFirstName(a);
  const second = primaryFirstName(b);

  if (!first || !second) return false;
  if (first === second) return true;
  if (first.startsWith(second) || second.startsWith(first)) return true;
  if ((nicknameMap[first] ?? []).includes(second)) return true;
  if ((nicknameMap[second] ?? []).includes(first)) return true;

  return false;
};

export const lastNamesMatch = (a: string, b: string): boolean => {
  const first = cleanNameToken(a);
  const second = cleanNameToken(b);

  if (!first || !second) return false;
  if (first === second) return true;

  return first.includes(second) || second.includes(first);
};

export const parseInstructorName = (rawName: string | null | undefined): InstructorNameParts => {
  const raw = (rawName ?? "").replace(/\s+/g, " ").trim();

  if (!raw || raw.toLowerCase() === "staff") {
    return {
      displayName: "Staff",
      firstName: "",
      lastName: "Staff",
      normalizedName: "staff"
    };
  }

  const commaIndex = raw.indexOf(",");
  if (commaIndex > -1) {
    const lastName = raw.slice(0, commaIndex).trim();
    const firstName = raw.slice(commaIndex + 1).trim();
    const displayName = [firstName, lastName].filter(Boolean).join(" ");

    return {
      displayName,
      firstName,
      lastName,
      normalizedName: normalizeInstructorName(displayName)
    };
  }

  const cleaned = raw.replace(nameSuffixes, "").replace(/\s+/g, " ").trim();
  const tokens = cleaned.split(" ").filter(Boolean);
  const lastName = tokens.length > 1 ? tokens[tokens.length - 1] : cleaned;
  const firstName = tokens.length > 1 ? tokens.slice(0, -1).join(" ") : "";

  return {
    displayName: cleaned,
    firstName,
    lastName,
    normalizedName: normalizeInstructorName(cleaned)
  };
};

export const instructorMatchKeys = (rawName: string): string[] => {
  const parts = parseInstructorName(rawName);
  const first = primaryFirstName(parts.firstName);
  const last = cleanNameToken(parts.lastName);
  const keys = new Set<string>([parts.normalizedName]);

  if (first && last) {
    keys.add(`${first}|${last}`);

    for (const alias of nicknameMap[first] ?? []) {
      keys.add(`${alias}|${last}`);
      keys.add(normalizeInstructorName(`${alias} ${parts.lastName}`));
    }
  }

  return [...keys].filter(Boolean);
};
