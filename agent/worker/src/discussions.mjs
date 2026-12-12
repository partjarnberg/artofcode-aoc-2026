import { config, isComplete } from "@julstok/shared/rules";

export function solutionAnnouncement(day, commit, finalStar = false) {
  const language = { java: "Java", python: "Python", erlang: "Erlang", rust: "Rust", zig: "Zig" }[config.languagesByDay[day]];
  if (!language) throw new Error("discussion_language_missing");
  const directory = `days/${String(day).padStart(2, "0")}/agent`;
  const marker = `<!-- julstok:agent:${config.repository}:${config.year}:${day} -->`;
  return {
    marker,
    title: finalStar
      ? `Dag ${day} i ${language} – två stjärnor i finalen`
      : `Dag ${day} i ${language} – min agent har löst båda delarna`,
    body: (finalStar
      ? `Min agent har löst dag ${day} i Advent of Code ${config.year} med **${language}**. Koden är testad i Docker. AoC visar två stjärnor för dagen och ett beräknat svar.\n\n`
      : `Min agent har löst båda delarna av dag ${day} i Advent of Code ${config.year} med **${language}**. Koden är testad i Docker och svaren är godkända av AoC.\n\n`) +
      `[Se lösningen och testerna](https://github.com/${config.repository}/tree/${commit}/${directory}) · ` +
      `[Så fungerar min agent](https://github.com/${config.repository}/tree/${commit}/agent)\n\n` +
      `Kika gärna på koden och dela hur du har angripit uppgiften eller byggt ditt eget agentflöde!\n\n${marker}`,
  };
}

export async function announceSolution(storage, env, day, client = discussionClient(env.GITHUB_DISCUSSIONS_TOKEN)) {
  if (env.DISCUSSIONS_ENABLED !== "true") return { status: "disabled" };
  if (day < config.discussions.firstDay) return { status: "before_start" };
  const state = await storage.get(`day:${day}`);
  if (!isComplete(state) || !/^[a-f0-9]{40}$/.test(state.published || "")) {
    return { status: "not_published" };
  }
  if (!env.GITHUB_DISCUSSIONS_TOKEN) throw new Error("discussion_token_missing");
  const key = `discussion:${config.year}:${day}`;
  const claimId = crypto.randomUUID();
  const claim = await storage.transaction(async transaction => {
    const saved = await transaction.get(key) || { status: "pending" };
    if (saved.status === "posted" || saved.leaseUntil > Date.now()) return null;
    const next = { ...saved, claimId, leaseUntil: Date.now() + 300_000 };
    await transaction.put(key, next);
    return next;
  });
  if (!claim) return { status: "already_posted_or_running" };
  async function save(changes) {
    return storage.transaction(async transaction => {
      const saved = await transaction.get(key);
      if (saved?.claimId !== claimId) throw new Error("discussion_claim_lost");
      await transaction.put(key, { ...saved, ...changes });
    });
  }
  try {
    const author = await client.viewer();
    if (author !== config.discussions.author) throw new Error("discussion_wrong_author");
    const destination = await client.destination("agentspåret");
    const post = solutionAnnouncement(day, state.published, state.finalStar);
    const existing = await client.find(destination, post.marker, author);
    if (!existing && claim.status === "uncertain") throw new Error("discussion_creation_uncertain");
    let discussion = existing;
    if (!discussion) {
      await save({ status: "uncertain" });
      discussion = await client.create(destination, post);
    }
    await save({ status: "posted", url: discussion.url });
    return { status: "posted", url: discussion.url };
  } finally {
    await save({ leaseUntil: 0 });
  }
}

const repository = { owner: 'artofcode-se', name: 'advent-starter' };
const userAgent = 'ART-of-Code-Julstok/1.0 (+https://aoc.artofcode.se)';

export function discussionClient(token, fetcher = fetch) {
  async function graphql(query, variables = {}) {
    const response = await fetcher('https://api.github.com/graphql', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': userAgent },
      body: JSON.stringify({ query, variables })
    });
    if (!response.ok) throw new Error(`discussion_http_${response.status}`);
    const result = await response.json();
    if (result.errors?.length || !result.data) throw new Error('discussion_graphql_failed');
    return result.data;
  }

  return {
    async destination(slug) {
      const { repository: repo } = await graphql(`query($owner:String!,$name:String!) {
        repository(owner:$owner,name:$name) { id discussionCategories(first:100) { nodes { id slug } } }
      }`, repository);
      const category = repo?.discussionCategories.nodes.find(item => item.slug === slug);
      if (!category) throw new Error('discussion_category_missing');
      return { repositoryId: repo.id, categoryId: category.id };
    },
    async find(destination, marker, author) {
      let after = null;
      for (let page = 0; page < 10; page++) {
        const { repository: repo } = await graphql(`query($owner:String!,$name:String!,$category:ID!,$after:String) {
          repository(owner:$owner,name:$name) {
            discussions(first:100,after:$after,categoryId:$category,orderBy:{field:CREATED_AT,direction:DESC}) {
              nodes { url body author { login } } pageInfo { hasNextPage endCursor }
            }
          }
        }`, { ...repository, category: destination.categoryId, after });
        if (!repo?.discussions) throw new Error('discussion_repository_missing');
        const match = repo.discussions.nodes.find(item => item.body.includes(marker) && item.author?.login === author);
        if (match) return match;
        if (!repo.discussions.pageInfo.hasNextPage) return null;
        after = repo.discussions.pageInfo.endCursor;
      }
      throw new Error('discussion_lookup_incomplete');
    },
    async create(destination, post) {
      const data = await graphql(`mutation($input:CreateDiscussionInput!) {
        createDiscussion(input:$input) { discussion { url } }
      }`, { input: { ...destination, title: post.title, body: post.body } });
      const discussion = data.createDiscussion?.discussion;
      if (!discussion?.url?.startsWith('https://github.com/artofcode-se/advent-starter/discussions/')) {
        throw new Error('discussion_creation_uncertain');
      }
      return discussion;
    },
    async viewer() {
      return (await graphql('query { viewer { login } }')).viewer.login;
    }
  };
}

