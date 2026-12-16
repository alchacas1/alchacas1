import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(resolve(root, 'profile/config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set; keeping sample data until a token is available.');
  process.exit(0);
}

const endpoint = 'https://api.github.com/graphql';
const headers = {
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
};

const profileQuery = `
  query($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      followers { totalCount }
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
      }
      repositories(
        first: 100,
        ownerAffiliations: OWNER,
        privacy: PUBLIC,
        isFork: false,
        orderBy: { field: STARGAZERS, direction: DESC }
      ) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes {
          name
          description
          url
          stargazerCount
          primaryLanguage { name color }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges { size node { name } }
          }
        }
      }
    }
  }
`;

const repositoryQuery = `
  query($login: String!, $cursor: String!) {
    user(login: $login) {
      repositories(
        first: 100,
        after: $cursor,
        ownerAffiliations: OWNER,
        privacy: PUBLIC,
        isFork: false,
        orderBy: { field: STARGAZERS, direction: DESC }
      ) {
        pageInfo { hasNextPage endCursor }
        nodes {
          name
          description
          url
          stargazerCount
          primaryLanguage { name color }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges { size node { name } }
          }
        }
      }
    }
  }
`;

async function graphql(query, variables) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) {
    throw new Error(`GitHub GraphQL request failed: HTTP ${response.status} ${response.statusText}`);
  }

  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL request failed: ${payload.errors.map((error) => error.message).join('; ')}`);
  }
  return payload.data;
}

const to = new Date();
const from = new Date(to.getTime() - 366 * 24 * 60 * 60 * 1000);
const variables = {
  login: config.username,
  from: from.toISOString(),
  to: to.toISOString(),
};

const initial = await graphql(profileQuery, variables);
if (!initial.user) {
  throw new Error(`GitHub user "${config.username}" was not found or is not accessible.`);
}

const user = initial.user;
const repositories = [...user.repositories.nodes];
let pageInfo = user.repositories.pageInfo;

while (pageInfo.hasNextPage) {
  const page = await graphql(repositoryQuery, {
    login: config.username,
    cursor: pageInfo.endCursor,
  });
  repositories.push(...page.user.repositories.nodes);
  pageInfo = page.user.repositories.pageInfo;
}

const languageSizes = new Map();
for (const repository of repositories) {
  for (const { size, node } of repository.languages.edges) {
    languageSizes.set(node.name, (languageSizes.get(node.name) ?? 0) + size);
  }
}

const calendar = user.contributionsCollection.contributionCalendar;
const days = calendar.weeks.flatMap((week) => week.contributionDays);
const activeDates = days.filter((day) => day.contributionCount > 0).map((day) => day.date);
let longest = { length: 0, start: '', end: '' };
let streak = { length: 0, start: '', end: '' };
for (const date of activeDates) {
  const previous = new Date(`${streak.end}T00:00:00Z`);
  const current = new Date(`${date}T00:00:00Z`);
  const consecutive = streak.length > 0 && current.getTime() - previous.getTime() === 24 * 60 * 60 * 1000;
  streak = consecutive
    ? { length: streak.length + 1, start: streak.start, end: date }
    : { length: 1, start: date, end: date };
  if (streak.length > longest.length) longest = { ...streak };
}

const today = new Date().toISOString().slice(0, 10);
const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
let currentStreak = 0;
let cursorDate = activeDates.includes(today) ? today : yesterday;
const activeSet = new Set(activeDates);
while (activeSet.has(cursorDate)) {
  currentStreak += 1;
  cursorDate = new Date(new Date(`${cursorDate}T00:00:00Z`).getTime() - 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

const data = {
  username: config.username,
  fetchedAt: new Date().toISOString(),
  sample: false,
  stats: {
    commits: user.contributionsCollection.totalCommitContributions,
    pullRequests: user.contributionsCollection.totalPullRequestContributions,
    issues: user.contributionsCollection.totalIssueContributions,
    stars: repositories.reduce((total, repository) => total + repository.stargazerCount, 0),
    repositories: user.repositories.totalCount,
    followers: user.followers.totalCount,
  },
  contributions: {
    total: calendar.totalContributions,
    days,
    currentStreak,
    longestStreak: longest,
  },
  languages: [...languageSizes.entries()]
    .map(([name, bytes]) => ({ name, bytes }))
    .sort((a, b) => b.bytes - a.bytes),
  repositories: repositories
    .sort((a, b) => b.stargazerCount - a.stargazerCount)
    .slice(0, 4)
    .map((repository) => ({
      name: repository.name,
      description: repository.description ?? 'No description provided.',
      url: repository.url,
      stars: repository.stargazerCount,
      language: repository.primaryLanguage?.name ?? 'Other',
      languageColor: repository.primaryLanguage?.color ?? '#E1141A',
    })),
};

const output = resolve(root, 'profile/data/github.json');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify(data, null, 2)}\n`);
console.log(`Fetched public GitHub data for ${config.username}.`);
