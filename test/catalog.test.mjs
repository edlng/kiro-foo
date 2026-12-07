import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
  mkdtemp,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import {
  buildInstallSet,
  loadCatalog,
  loadModelPolicy,
  parseClaudeAgent,
  parseCodexAgent,
  sha256,
  validateCatalog,
} from '../scripts/catalog-lib.mjs';

const POLICY = {
  minimumClaudeEffort: 'medium',
  profiles: {
    haiku: {
      claude: { model: 'haiku', effort: 'medium' },
      codex: { model: 'openai.gpt-5.6-luna', effort: 'xhigh' },
    },
    sonnet: {
      claude: { model: 'sonnet', effort: 'medium' },
      codex: { model: 'openai.gpt-5.6-luna', effort: 'xhigh' },
    },
    opus: {
      claude: { model: 'opus', effort: 'medium' },
      codex: { model: 'openai.gpt-6.1-sol', effort: 'high' },
    },
  },
};

const DESCRIPTION = 'Worker agent that executes one scoped implementation task.';
const REPOSITORY_ROOT = fileURLToPath(new URL('..', import.meta.url));
const execFileAsync = promisify(execFile);

const AGENT_MATRIX = [
  ['builder', 'implementation', 'sonnet', 'workspace-write'],
  ['code-reviewer', 'quality-assurance', 'sonnet', 'read-only'],
  ['explore', 'research', 'haiku', 'read-only'],
  ['photon-lead', 'orchestration', 'opus', 'workspace-write'],
  ['research-validator', 'research', 'sonnet', 'read-only'],
  ['researcher', 'research', 'sonnet', 'read-only'],
  ['tester', 'quality-assurance', 'sonnet', 'workspace-write'],
  ['validator', 'quality-assurance', 'opus', 'read-only'],
].map(([name, category, profile, sandbox]) => ({
  name,
  category,
  profile,
  sandbox,
}));


const UNIVERSAL_SKILL_NAMES = [
  'benchmark-checklist',
  'blast-radius',
  'code-review-excellence',
  'correct',
  'crash-course',
  'daily-log',
  'how',
  'implement-task',
  'in-your-own-words',
  'pr-comment-humanizer',
  'principle-attack-the-premise',
  'principle-boundary-discipline',
  'principle-encode-lessons-in-structure',
  'principle-explain-the-number',
  'principle-fix-root-causes',
  'principle-guard-the-context-window',
  'principle-make-operations-idempotent',
  'principle-minimize-reader-load',
  'principle-prove-it-works',
  'principle-separate-before-serializing-shared-state',
  'principle-sequence-verifiable-units',
  'principle-subtract-before-you-add',
  'principle-test-behavior-not-implementation',
  'reflect',
  'review-addressed-comments',
  'review-code',
  'review-pr',
  'sharpen',
  'show-me-your-work',
  'tdd',
  'teach',
  'technical-writing',
  'unslop',
  'update-skill',
  'update-sysprompts',
  'why',
  'write-issue',
  'write-pr',
  'write-pr-comments',
];

const SUPERPOWERS_SKILL_NAMES = new Set([
  'brainstorming',
  'dispatching-parallel-agents',
  'executing-plans',
  'finishing-a-development-branch',
  'receiving-code-review',
  'requesting-code-review',
  'subagent-driven-development',
  'systematic-debugging',
  'test-driven-development',
  'using-git-worktrees',
  'using-superpowers',
  'verification-before-completion',
  'writing-plans',
  'writing-skills',
]);

const UNIVERSAL_SOURCE_SNAPSHOT = [
  'benchmark-checklist/SKILL.md e3044e7c8f6c8e1d182a462d77f18fdae69ae1d3d5f31dd6b82886586ca7f950 0644',
  'blast-radius/SKILL.md e15ce604ed5202c0750c344972d1c7d1c9f6deecbb6b7d968d357e5085d16b3d 0644',
  'code-review-excellence/SKILL.md 464ce0078951cdb318fa4ebb1ac307f391b1f0acdc8cbba90b14071bdf68058f 0644',
  'correct/SKILL.md e347045d00c967a0b831ef883cc6ac79d21329aa10b5968637df95de7febf0ba 0644',
  'correct/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'crash-course/SKILL.md 4f379d601320cf816ab26d33e84d8fc943e0b1304677388f74f00cf783ea9620 0644',
  'crash-course/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'daily-log/SKILL.md e99989f84cbcead8a285c40c53812a82f55fb8c59d5f1d840a1cc904826740df 0644',
  'daily-log/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'how/SKILL.md 541153ed2bc667660340a28a66eb5238889fd626521d11707ae46df44157ef30 0644',
  'how/references/explainer-prompt.md ddb89cebefc24e2b54517a331aedfe045b6971e101f45c71b8cef4cccff45bff 0644',
  'how/references/explorer-prompt.md 6300128385ee940fd42ecb84b0e623435440a2dc283eae54ee4a52ba56947ba1 0644',
  'implement-task/SKILL.md 3cd80214c9dfdbf5fdc3ac6e5eed29b4905c54400159b604079e240bcf01e785 0644',
  'implement-task/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'in-your-own-words/SKILL.md fa8ba74e27d7be371dc270ec78bbf816411477d0dfab185356c861ac8dd413ad 0644',
  'in-your-own-words/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'pr-comment-humanizer/SKILL.md 0e54363f80e6b904198a379e5cbc30444287ae2309c291ad0d135f0fe10b22b2 0644',
  'principle-attack-the-premise/SKILL.md 523c2584644cf4746c07e27de6222a7b98434c0dc5c96cdf13428150a1919e5a 0644',
  'principle-boundary-discipline/SKILL.md 29852b3ab0e3b043c62318751f445a38fedb36f3b050e71e80aab41fb08a8b00 0644',
  'principle-encode-lessons-in-structure/SKILL.md d10983ec0f3637b6e114ed25dc0f6720a40f302e2165223a17ee2372b46afc68 0644',
  'principle-explain-the-number/SKILL.md 826cafad8454fe0e37d8ad73236766770428eed4c79a1ac75e2b488dd43a539b 0644',
  'principle-fix-root-causes/SKILL.md e148a7bdbb56c9e1b1382d9fd2c2239acf672b98dfd0027458884dc33c30a71b 0644',
  'principle-guard-the-context-window/SKILL.md 478752e80498d65c173f52c95db65322bbc98fb31139e406e160e54a5a11aa2b 0644',
  'principle-make-operations-idempotent/SKILL.md 74d80172141c4b4bad93220b092e4aac563c3a5b9b4b678dcb4e3ec415e3b69d 0644',
  'principle-minimize-reader-load/SKILL.md 5ad6854f7824aa73cb517f996c715499ff92989b53076c017ad83737986c0b00 0644',
  'principle-prove-it-works/SKILL.md 89b9eb71b5d20d258830b31569ec47b7295441ae8e66178dddd0076d02ed8c87 0644',
  'principle-separate-before-serializing-shared-state/SKILL.md 8b1770a78e89adb0076a30aba568d0a9fe3072048a96d908eff1b20394161d60 0644',
  'principle-sequence-verifiable-units/SKILL.md 7c7c3563f3886aa7fe19f45947ef5176964b44f9595f0e913a55e05486cf993f 0644',
  'principle-subtract-before-you-add/SKILL.md a273e3955fc39223088149d7a1a955b5d44e143fd1d9d4c8e4945353b8b81344 0644',
  'principle-test-behavior-not-implementation/SKILL.md 0d1092aefb21dbf94a1a0af5534e1679b944c5b6d2b38103fd57d1ed571514a2 0644',
  'reflect/SKILL.md 4fd4d95f6ace015a297b12beac33fad0973ce828fc83df632b2cf9f5c56516f9 0644',
  'reflect/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'reflect/references/reviewer.md ae738095d819767ac1bc4ca22a534820447890eed41746878d8815245efbab6d 0644',
  'reflect/references/synthesis.md 205554f959c1660a3b155ee08572ac7c7e324754850914bb5b3c0c6037ac8164 0644',
  'review-addressed-comments/SKILL.md 25283cb89fd71a42553277c6617f14d6b2e382af157450f617414592616b8806 0644',
  'review-addressed-comments/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'review-code/SKILL.md 97463cdb6e0885fd9c94b3c34773ca8ffb3e3de6daa5ca8c1139b8d540dd9a09 0644',
  'review-pr/SKILL.md 10d52db42ae2e60a23eff3e7da1d93554b68575e80193ff8e39a6a44e267d81e 0644',
  'review-pr/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'sharpen/SKILL.md 563dfc460c605d311e650726288e2f1cbd61eab817db178d6e7e29643e07e7a2 0644',
  'sharpen/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'show-me-your-work/SKILL.md 841416b161e178712173cd208fdd49e4150d1456ca25a16d7ce82f50955a98da 0644',
  'show-me-your-work/references/decision-log-template.tsv 6779378006a2f5225e8c06deb84f1d913fb532041ebbb6e50d94600bfe3f4b76 0644',
  'show-me-your-work/scripts/log.sh a65a4bc5fb7cdeadbdb7b7ff1ca4682f4d9c42420942b2977cd17b46c4ac338e 0755',
  'tdd/SKILL.md c80ccd382d26288085623e307aeafa91e0a23dc36b3f64030e72793ff070037d 0644',
  'teach/SKILL.md 90640fb2d44a1eb669cd0aee7a164be6ede554282b6c201dd7c9e3f7f57b5206 0644',
  'teach/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'technical-writing/SKILL.md 16eaafb3bc672d6a5c18fbd088b25c1086f63cd434cceaa9435dbb230e4f69d6 0644',
  'unslop/SKILL.md aba6db26aca62bafc06f93e8e2d45aa5c3962e1a02d7d1ca57b394d711b922e9 0644',
  'unslop/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'update-skill/SKILL.md f203868fee98ce1c8f7879a48e17f5bf5e1cf86b07b612017731859e9b6f869f 0644',
  'update-skill/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'update-sysprompts/SKILL.md 158a32405176f772b929a3e390761e540b53f4522972cec0a60cec4af9113b73 0644',
  'update-sysprompts/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'why/SKILL.md 140619e7ca1931ed2012932fa06c90c49c2bb7a3f5895b40e830a7d89c80633f 0644',
  'why/references/epistemics.md fcc0f559c072832c869a5ada72434b4849320a637ae63c09e8ee14f7ad787059 0644',
  'why/references/investigator-prompt.md 762c970fc74c0de46bda0b6944a335dfa055fd5afdc3a3a508165b0f6588f4a3 0644',
  'why/references/source-playbook.md 66e640e6943b91ffcf774e5558faaf3659636eee6d4c552ee2b40eb63f19b95d 0644',
  'why/references/sources/code-archaeology.md 8c14aa382f0de40829b2668d43e3f54814480bb93a486c9282ada4003f6b9dbd 0644',
  'why/references/sources/incident-postmortem.md 11289668e55190e752eabb5085bdb41d085e1eaecf1c968c252a2a80471bc3b5 0644',
  'why/references/sources/pippin.md 6068b4add52455585c181e0bf59fd104446a0551e32d00985380ceb608c7c656 0644',
  'why/references/sources/wiki.md a3a7a019ede6546b960004bffb9e9fcb52ad724f26b3706a6265daaf1ea922b8 0644',
  'why/references/synthesizer-prompt.md 733a3e9cf897b1aca56aaddeae01a3832e4bfed024c2f602db2d1bf807d7a73b 0644',
  'write-issue/SKILL.md 13868152ef77a7d3ccec6dfbed7f818998bee9e730ad2d7c49515c6a38f66f1a 0644',
  'write-pr-comments/SKILL.md 278d895d740dbbd1b45e77ffa479aa0f49a31786411fcfac1f4a71015002a155 0644',
  'write-pr-comments/agents/openai.yaml a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94 0644',
  'write-pr/SKILL.md 3a7d641fb3adade8d487fed37cfaa10263ee6547ec8498e3e2a17458f3c3f054 0644',
].map((snapshot) => {
  const [relativePath, hash, mode] = snapshot.split(' ');
  return {
    relativePath,
    hash,
    mode: Number.parseInt(mode, 8),
  };
});

const INTENTIONAL_UNIVERSAL_HASHES = new Map();
const CONCRETE_PROVIDER_ID =
  /\b(?:claude-(?:haiku|sonnet|opus)-[\w.-]+|openai\.gpt-[\w.-]+)\b/i;

const KIRO_PROMPT_SHA256 = {
  builder: 'a2ab3005bf9b72274690ae780e96a33a6588a90a528f36cdb19c41bed0bc3d66',
  'code-reviewer': '1a5ddb3dd222bb30c4789b61574b89cc242f54f8939e7b265c3ab58a4980ddf0',
  explore: 'fa5ce2ea004cc1258061970f98d3916690f4db4e527df032430c8e950594face',
  'photon-lead': 'c8516655ae87c2d2b0f972f9b8fb72eebcafa2712abb3e84f18928738a1d580d',
  'research-validator': 'c0b17309751b84a549e5587cd5cfdbc2be897ac74d8259948ad12ecd36024dfe',
  researcher: '0adcd287058b3e998032463dd41c43aaadfd5eddef413030cd5f5ef636a1a263',
  tester: '2a872af0eb68fbb390bcfa90d5ef0597d1a2baa0645cece61beefb834ee35497',
  validator: '765025ba094fa45a51ab77d67cada9a2a7570372f70619697dadd2ba2efd85dc',
};

const KIRO_JSON_SHA256 = {
  builder: '5e37d98db3ccc2d14de457aeb5fd66d3aac0d132e6718b8ce00702a8022ef322',
  'code-reviewer': 'a4da35181264bcb54fec1452020f4eb533dde15669729fc038e918f4dd152166',
  explore: 'c9288066fc5443680a6b9faed447e21da78ece2e1c49b2f79f3f57b9739d24e5',
  'photon-lead': '246b07c11d816d41893ababe3d920638d77ad2bc43db21c06484cc1e9903ac73',
  'research-validator': '36bddb25df064a14c45daef63f658e1823c04aafb82537abfa90cb469c93d30c',
  researcher: 'd234a3721fe7a6b666baf92fdcfb3b5512f3225a1d4076f21c1338882fe3a2e9',
  tester: '0ea6a58a1f28d5aa0ddd8508a3bdba470c030c838a99495dd6e9297899293456',
  validator: 'de286ba2adcd80c2950fe298c0bd6d0a28133e3ee7717819ada5f02c866f8232',
};

const FIXTURE_FILES = {
  'platforms/model-policy.json': `${JSON.stringify(POLICY, null, 2)}\n`,
  'agents/builder/manifest.json': `${JSON.stringify({
    name: 'builder',
    description: DESCRIPTION,
    category: 'implementation',
    profile: 'sonnet',
    platforms: ['claude', 'codex', 'kiro'],
  }, null, 2)}\n`,
  'agents/builder/claude.md': `---
name: builder
description: ${DESCRIPTION}
model: sonnet
effort: medium
tools:
  - Read
  - Write
metadata:
  owner: catalog
---

Implement the scoped task.
`,
  'agents/builder/codex.toml': `name = "builder"
description = "${DESCRIPTION}"
model = "openai.gpt-5.6-luna"
model_reasoning_effort = "xhigh"
sandbox_mode = "workspace-write"
developer_instructions = """
Implement the scoped task.
"""
`,
  'skills/universal/write-pr/SKILL.md': `---
name: write-pr
description: >-
  Write a pull request description from the current changes.
compatibility:
  - claude
  - codex
metadata:
  source: catalog
---

Read [the local guide](references/guide.md), \`_shared/common.md\`, and
\`../_shared/common.md\`.
`,
  'skills/universal/write-pr/references/guide.md': '# Guide\n',
  'skills/claude/review-pr/SKILL.md': `---
name: review-pr
description: Review a pull request with Claude-native tools.
---

Review the pull request.
`,
  'skills/codex/review-pr/SKILL.md': `---
name: review-pr
description: Review a pull request with Codex-native tools.
---

Review the pull request.
`,
  'skills/_shared/common.md': '# Shared guidance\n',
};

async function writeFixtureFile(root, relativePath, contents) {
  const absolutePath = path.join(root, relativePath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, contents);
}

async function createFixture(
  t,
  overrides = {},
  prefix = path.join(tmpdir(), 'agents-catalog-'),
) {
  const root = await mkdtemp(prefix);
  t.after(() => rm(root, { recursive: true, force: true }));

  const files = { ...FIXTURE_FILES, ...overrides };
  for (const [relativePath, contents] of Object.entries(files)) {
    if (contents !== null) {
      await writeFixtureFile(root, relativePath, contents);
    }
  }
  return root;
}

async function createCompleteCliFixture(t) {
  const root = await createFixture(
    t,
    {
      'skills/claude/review-pr/SKILL.md': null,
      'skills/codex/review-pr/SKILL.md': null,
    },
    path.join(REPOSITORY_ROOT, 'test', '.catalog-cli-'),
  );

  for (let index = 1; index <= 7; index += 1) {
    const name = `agent-${String(index).padStart(2, '0')}`;
    const description = `Fixture agent ${index}.`;
    await writeFixtureFile(root, `agents/${name}/manifest.json`, `${JSON.stringify({
      name,
      description,
      category: 'testing',
      profile: 'haiku',
      platforms: ['claude', 'codex'],
    }, null, 2)}\n`);
    await writeFixtureFile(root, `agents/${name}/claude.md`, `---
name: ${name}
description: ${description}
model: haiku
effort: medium
---

Test the fixture.
`);
    await writeFixtureFile(root, `agents/${name}/codex.toml`, `name = "${name}"
description = "${description}"
model = "openai.gpt-5.6-luna"
model_reasoning_effort = "xhigh"
sandbox_mode = "read-only"
developer_instructions = "Test the fixture."
`);
  }

  for (let index = 1; index <= 38; index += 1) {
    const name = `universal-${String(index).padStart(2, '0')}`;
    await writeFixtureFile(root, `skills/universal/${name}/SKILL.md`, `---
name: ${name}
description: Universal fixture skill ${index}.
---
`);
  }

  for (let index = 1; index <= 0; index += 1) {
    const name = `platform-${String(index).padStart(2, '0')}`;
    for (const platform of ['claude', 'codex']) {
      await writeFixtureFile(root, `skills/${platform}/${name}/SKILL.md`, `---
name: ${name}
description: ${platform} fixture skill ${index}.
---
`);
    }
  }

  for (const script of ['catalog-lib.mjs', 'validate-catalog.mjs']) {
    await writeFixtureFile(
      root,
      `scripts/${script}`,
      await readFile(path.join(REPOSITORY_ROOT, 'scripts', script), 'utf8'),
    );
  }
  return root;
}

async function createTestSymlink(t, target, linkPath, type) {
  try {
    await symlink(target, linkPath, type);
    return true;
  } catch (error) {
    if (error.code === 'EPERM' || error.code === 'EACCES') {
      t.skip(`symlink creation unavailable: ${error.code}`);
      return false;
    }
    throw error;
  }
}

function messagesFor(catalog, policy = POLICY) {
  return validateCatalog(catalog, policy);
}

function canonicalizeJson(value) {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJson);
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonicalizeJson(value[key])]),
    );
  }
  return value;
}

test('production agent matrix has complete native families and retained Kiro behavior', async () => {
  const catalog = await loadCatalog(REPOSITORY_ROOT);
  const policy = await loadModelPolicy(REPOSITORY_ROOT);
  const expectedNames = AGENT_MATRIX.map(({ name }) => name);

  assert.equal(catalog.agents.length, 8);
  assert.deepEqual(
    catalog.agents.map(({ manifest }) => manifest.name),
    expectedNames,
  );

  for (const expected of AGENT_MATRIX) {
    const agent = catalog.agents.find(
      ({ manifest }) => manifest.name === expected.name,
    );
    assert.ok(agent, `${expected.name}: missing agent family`);

    assert.equal(agent.manifest.category, expected.category);
    assert.equal(agent.manifest.profile, expected.profile);
    assert.deepEqual(agent.manifest.platforms, ['claude', 'codex', 'kiro']);

    assert.equal(agent.claude.name, agent.manifest.name);
    assert.equal(agent.claude.description, agent.manifest.description);
    assert.equal(
      agent.claude.model,
      policy.profiles[expected.profile].claude.model,
    );
    assert.equal(
      agent.claude.effort,
      policy.profiles[expected.profile].claude.effort,
    );
    assert.ok(
      agent.claude.instructions.trim().length > 0,
      `${expected.name}: Claude instructions must not be empty`,
    );
    assert.doesNotMatch(
      agent.claude.instructions,
      /~\/\.kiro|_shared\/security-constraints/,
      `${expected.name}: Claude instructions contain unresolved Kiro paths`,
    );

    assert.equal(agent.codex.name, agent.manifest.name);
    assert.equal(agent.codex.description, agent.manifest.description);
    assert.equal(
      agent.codex.model,
      policy.profiles[expected.profile].codex.model,
    );
    assert.equal(
      agent.codex.model_reasoning_effort,
      policy.profiles[expected.profile].codex.effort,
    );
    assert.equal(agent.codex.sandbox_mode, expected.sandbox);
    assert.ok(
      agent.codex.developer_instructions.trim().length > 0,
      `${expected.name}: Codex instructions must not be empty`,
    );
    assert.doesNotMatch(
      agent.codex.developer_instructions,
      /~\/\.kiro|_shared\/security-constraints|mcp__|firecrawl_(?:search|scrape|map|extract)|\|\s*Agent\s*\|\s*Role\s*\|\s*Tools|\b(?:Haiku|Sonnet|Opus)\b|claude-(?:haiku|sonnet|opus)-[\w.-]+/i,
      `${expected.name}: Codex instructions contain provider-specific vocabulary`,
    );

    const familyDirectory = path.join(
      REPOSITORY_ROOT,
      'agents',
      expected.name,
    );
    const kiro = JSON.parse(await readFile(
      path.join(familyDirectory, 'kiro.json'),
      'utf8',
    ));
    const kiroPrompt = await readFile(path.join(
      familyDirectory,
      'kiro-prompt.md',
    ));
    assert.equal(kiro.name, expected.name);
    assert.ok(
      kiroPrompt.toString('utf8').trim().length > 0,
      `${expected.name}: retained Kiro prompt must not be empty`,
    );
    assert.equal(
      sha256(kiroPrompt),
      KIRO_PROMPT_SHA256[expected.name],
      `${expected.name}: retained Kiro prompt bytes changed`,
    );
    assert.equal(kiro.prompt, 'file://./kiro-prompt.md');
    kiro.prompt = `file://./${expected.name}-prompt.md`;
    assert.equal(
      sha256(JSON.stringify(canonicalizeJson(kiro))),
      KIRO_JSON_SHA256[expected.name],
      `${expected.name}: retained Kiro JSON behavior changed`,
    );
  }

  const flatAgentFiles = (await readdir(path.join(REPOSITORY_ROOT, 'agents'), {
    withFileTypes: true,
  }))
    .filter((entry) => entry.isFile())
    .map(({ name }) => name)
    .filter((name) => name.endsWith('.json') || name.endsWith('-prompt.md'));
  assert.deepEqual(flatAgentFiles, []);
});


test('does not distribute skills sourced from obra/superpowers', async () => {
  for (const relativeRoot of ['skills/universal', 'skills/claude', 'skills/codex']) {
    const entries = await readdir(path.join(REPOSITORY_ROOT, relativeRoot), {
      withFileTypes: true,
    }).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const importedSkills = entries
      .filter((entry) => entry.isDirectory() && SUPERPOWERS_SKILL_NAMES.has(entry.name))
      .map((entry) => entry.name)
      .sort();

    assert.deepEqual(importedSkills, [], `${relativeRoot} still contains Superpowers skills`);
  }
});

test('production universal skills preserve the complete source snapshot for both platforms', async () => {
  const catalog = await loadCatalog(REPOSITORY_ROOT);
  const policy = await loadModelPolicy(REPOSITORY_ROOT);
  const universal = catalog.skillVariants.universal;

  assert.deepEqual(
    universal.map(({ name }) => name),
    UNIVERSAL_SKILL_NAMES,
  );
  assert.equal(
    universal.reduce((count, variant) => count + variant.files.length, 0),
    67,
  );

  const expectedFiles = UNIVERSAL_SOURCE_SNAPSHOT.map((source) => ({
    ...source,
    relativePath: source.relativePath,
    hash: INTENTIONAL_UNIVERSAL_HASHES.get(source.relativePath) ?? source.hash,
  })).sort((left, right) => left.relativePath.localeCompare(right.relativePath));
  const actualFiles = [];
  for (const variant of universal) {
    for (const file of variant.files) {
      const relativePath = `${variant.name}/${file.name}`;
      assert.doesNotMatch(
        file.contents.toString('utf8'),
        CONCRETE_PROVIDER_ID,
        `${relativePath}: contains a concrete provider model ID`,
      );
      actualFiles.push({
        relativePath,
        hash: sha256(file.contents),
        mode: (await stat(file.path)).mode & 0o777,
      });
    }
  }
  actualFiles.sort((left, right) => left.relativePath.localeCompare(right.relativePath));
  assert.deepEqual(actualFiles, expectedFiles);

  const universalErrors = validateCatalog(catalog, policy).filter(
    (error) => error.includes('universal skill')
      || error.startsWith('skills/universal/'),
  );
  assert.deepEqual(universalErrors, []);

  const installFiles = (platform) => buildInstallSet(catalog, platform).skills
    .filter(({ name }) => UNIVERSAL_SKILL_NAMES.includes(name))
    .flatMap((skill) => skill.files.map((file) => ({
      skill: skill.name,
      name: file.name,
      source: path.relative(REPOSITORY_ROOT, file.path).split(path.sep).join('/'),
      hash: sha256(file.contents),
      mode: file.mode,
    })))
    .sort((left, right) => left.source.localeCompare(right.source));
  const claudeFiles = installFiles('claude');
  const codexFiles = installFiles('codex');
  const expectedInstallFiles = expectedFiles
    .map((file) => {
      const [skill, ...nameParts] = file.relativePath.split('/');
      return {
        skill,
        name: nameParts.join('/'),
        source: `skills/universal/${file.relativePath}`,
        hash: file.hash,
        mode: file.mode,
      };
    })
    .sort((left, right) => left.source.localeCompare(right.source));
  assert.equal(claudeFiles.length, 67);
  assert.deepEqual(claudeFiles, expectedInstallFiles);
  assert.deepEqual(claudeFiles, codexFiles);

  for (const name of UNIVERSAL_SKILL_NAMES) {
    const { stdout: legacyFiles } = await execFileAsync(
      'git',
      ['ls-files', '--', `skills/${name}`],
      { cwd: REPOSITORY_ROOT },
    );
    const present = [];
    for (const file of legacyFiles.split('\n').filter(Boolean)) {
      if (await stat(path.join(REPOSITORY_ROOT, file)).catch(() => null)) present.push(file);
    }
    assert.deepEqual(present, [], `${name}: legacy source directory is still tracked`);
  }
});

test('loads the exact model policy and a complete catalog fixture', async (t) => {
  const root = await createFixture(t);

  const policy = await loadModelPolicy(REPOSITORY_ROOT);
  const catalog = await loadCatalog(root);

  assert.deepEqual(policy, POLICY);
  assert.equal(catalog.agents.length, 1);
  assert.equal(catalog.skills.length, 2);
  assert.deepEqual(
    catalog.skillVariants,
    {
      universal: [catalog.skills[1].variants.universal],
      claude: [catalog.skills[0].variants.claude],
      codex: [catalog.skills[0].variants.codex],
    },
  );
  assert.deepEqual(validateCatalog(catalog, policy), []);
});

test('parses native agent formats and builds platform install sets', async (t) => {
  const root = await createFixture(t);
  const claudePath = path.join(root, 'agents/builder/claude.md');
  const codexPath = path.join(root, 'agents/builder/codex.toml');
  const claude = parseClaudeAgent(await readFile(claudePath, 'utf8'), claudePath);
  const codex = parseCodexAgent(await readFile(codexPath, 'utf8'), codexPath);
  const catalog = await loadCatalog(root);

  assert.equal(claude.model, POLICY.profiles.sonnet.claude.model);
  assert.deepEqual(claude.tools, ['Read', 'Write']);
  assert.match(claude.instructions, /Implement the scoped task/);
  assert.equal(codex.model_reasoning_effort, 'xhigh');
  assert.match(codex.developer_instructions, /Implement the scoped task/);
  assert.equal(sha256('catalog'), '652f55016243bf1b9f1bbea46d5749ef892dbe394e46de9d66ab1aacf0b4af57');

  const claudeSet = buildInstallSet(catalog, 'claude');
  const codexSet = buildInstallSet(catalog, 'codex');
  assert.equal(claudeSet.agents[0].path, claudePath);
  assert.equal(codexSet.agents[0].path, codexPath);
  assert.deepEqual(claudeSet.skills.map(({ name }) => name), ['review-pr', 'write-pr']);
  assert.deepEqual(codexSet.skills.map(({ name }) => name), ['review-pr', 'write-pr']);
  assert.equal(
    claudeSet.skills.find(({ name }) => name === 'write-pr').path,
    codexSet.skills.find(({ name }) => name === 'write-pr').path,
  );
  assert.equal(claudeSet.sharedFiles.length, 1);
  assert.throws(() => buildInstallSet(catalog, 'kiro'), /unsupported platform "kiro"/);
});

test('rejects Claude effort below the configured minimum', async (t) => {
  const root = await createFixture(t, {
    'agents/builder/claude.md': FIXTURE_FILES['agents/builder/claude.md'].replace(
      'effort: medium',
      'effort: low',
    ),
  });

  const errors = messagesFor(await loadCatalog(root));
  assert.ok(errors.includes('builder: Claude effort "low" is below required "medium"'));
});

test('rejects universal skill names duplicated in either platform install set', async (t) => {
  const root = await createFixture(t, {
    'skills/universal/review-pr/SKILL.md': `---
name: review-pr
description: A duplicate universal review skill.
---
`,
  });

  const errors = messagesFor(await loadCatalog(root));
  assert.ok(errors.includes('skill "review-pr" exists in universal and claude'));
  assert.ok(errors.includes('skill "review-pr" exists in universal and codex'));
});

test('reports malformed YAML frontmatter with its source path', async (t) => {
  const root = await createFixture(t, {
    'agents/builder/claude.md': `---
name: [builder
---
Broken YAML.
`,
  });

  await assert.rejects(
    () => loadCatalog(root),
    /agents[/\\]builder[/\\]claude\.md: invalid YAML frontmatter/,
  );
});

test('reports malformed TOML with its source path', async (t) => {
  const root = await createFixture(t, {
    'agents/builder/codex.toml': 'name = "builder"\nmodel = [\n',
  });

  await assert.rejects(
    () => loadCatalog(root),
    /agents[/\\]builder[/\\]codex\.toml: invalid TOML/,
  );
});

test('rejects native metadata and models that differ from the manifest policy', async (t) => {
  const root = await createFixture(t, {
    'agents/builder/claude.md': FIXTURE_FILES['agents/builder/claude.md'].replace(
      `description: ${DESCRIPTION}`,
      'description: Different description.',
    ),
    'agents/builder/codex.toml': FIXTURE_FILES['agents/builder/codex.toml'].replace(
      'openai.gpt-5.6-luna',
      'openai.gpt-5.6-sol',
    ),
  });

  const errors = messagesFor(await loadCatalog(root));
  assert.ok(errors.includes('builder: Claude description does not match manifest'));
  assert.ok(errors.includes(
    'builder: Codex model "openai.gpt-5.6-sol" does not match profile "sonnet" model "openai.gpt-5.6-luna"',
  ));
});

test('reports missing provider sections in a recognized model profile', async (t) => {
  const root = await createFixture(t);
  const policy = structuredClone(POLICY);
  delete policy.profiles.sonnet.claude;
  delete policy.profiles.sonnet.codex;

  const errors = messagesFor(await loadCatalog(root), policy);
  assert.ok(errors.includes('model profile "sonnet": missing Claude policy'));
  assert.ok(errors.includes('model profile "sonnet": missing Codex policy'));
});

test('reports missing required fields in recognized model provider policies', async (t) => {
  const root = await createFixture(t);
  const policy = structuredClone(POLICY);
  policy.profiles.sonnet.claude = {};
  policy.profiles.sonnet.codex = {};

  const errors = messagesFor(await loadCatalog(root), policy);
  assert.ok(errors.includes(
    'model profile "sonnet": Claude policy requires a non-empty model',
  ));
  assert.ok(errors.includes(
    'model profile "sonnet": Claude policy requires a non-empty effort',
  ));
  assert.ok(errors.includes(
    'model profile "sonnet": Codex policy requires a non-empty model',
  ));
  assert.ok(errors.includes(
    'model profile "sonnet": Codex policy requires a non-empty effort',
  ));
});

test('rejects concrete provider model IDs in universal skills', async (t) => {
  const root = await createFixture(t, {
    'skills/universal/write-pr/SKILL.md':
      `${FIXTURE_FILES['skills/universal/write-pr/SKILL.md']}\nUse global.anthropic.claude-opus-4-8 here.\n`,
  });

  const errors = messagesFor(await loadCatalog(root));
  assert.ok(errors.includes('universal skill "write-pr" contains concrete provider model ID "global.anthropic.claude-opus-4-8"'));
});

test('rejects invalid skill names and frontmatter name mismatches', async (t) => {
  const root = await createFixture(t, {
    'skills/claude/Bad_Name/SKILL.md': `---
name: another-name
description: Invalid skill metadata.
---
`,
  });

  const errors = messagesFor(await loadCatalog(root));
  assert.ok(errors.includes('skills/claude/Bad_Name/SKILL.md: skill name "Bad_Name" is invalid'));
  assert.ok(errors.includes(
    'skills/claude/Bad_Name/SKILL.md: frontmatter name "another-name" does not match directory "Bad_Name"',
  ));
});

test('rejects absolute and escaping skill references', async (t) => {
  const root = await createFixture(t, {
    'skills/codex/review-pr/SKILL.md': `---
name: review-pr
description: Review a pull request with unsafe references.
---

Read [an absolute file](/etc/passwd) and [an escaping file](../../secrets.md).
`,
  });

  const errors = messagesFor(await loadCatalog(root));
  assert.ok(errors.includes(
    'skills/codex/review-pr/SKILL.md: unsafe absolute reference "/etc/passwd"',
  ));
  assert.ok(errors.includes(
    'skills/codex/review-pr/SKILL.md: reference "../../secrets.md" escapes the skill or shared directory',
  ));
});

test('rejects Windows drive-letter and UNC absolute skill references', async (t) => {
  const root = await createFixture(t, {
    'skills/codex/review-pr/SKILL.md': `---
name: review-pr
description: Review a pull request with unsafe Windows references.
---

Read [a drive path](C:\\temp\\guide.md) and
[a UNC path](\\\\server\\share\\guide.md).
`,
  });

  const errors = messagesFor(await loadCatalog(root));
  assert.ok(errors.includes(
    'skills/codex/review-pr/SKILL.md: unsafe absolute reference "C:\\temp\\guide.md"',
  ));
  assert.ok(errors.includes(
    'skills/codex/review-pr/SKILL.md: unsafe absolute reference "\\\\server\\share\\guide.md"',
  ));
});

test('rejects Windows-style escaping skill references', async (t) => {
  const root = await createFixture(t, {
    'skills/codex/review-pr/SKILL.md': `---
name: review-pr
description: Review a pull request with an escaping Windows reference.
---

Read [an escaping file](..\\..\\secrets.md).
`,
  });

  const errors = messagesFor(await loadCatalog(root));
  assert.ok(errors.includes(
    'skills/codex/review-pr/SKILL.md: reference "..\\..\\secrets.md" escapes the skill or shared directory',
  ));
});

test('rejects case-insensitive file URIs and Windows drive-relative references', async (t) => {
  const root = await createFixture(t, {
    'skills/codex/review-pr/SKILL.md': `---
name: review-pr
description: Review a pull request with unsafe URI-like references.
---

Read [a file URI](FILE:/etc/passwd) and
[a drive-relative path](C:..\\..\\secret.md).
`,
  });

  const errors = messagesFor(await loadCatalog(root));
  assert.ok(errors.includes(
    'skills/codex/review-pr/SKILL.md: unsafe absolute reference "FILE:/etc/passwd"',
  ));
  assert.ok(errors.includes(
    'skills/codex/review-pr/SKILL.md: unsafe absolute reference "C:..\\..\\secret.md"',
  ));
});

test('ignores inline code examples that are not supported relative file references', async (t) => {
  const root = await createFixture(t, {
    'skills/universal/write-pr/SKILL.md': `---
name: write-pr
description: A skill with command and API examples.
---

Use \`/\`, \`/api/v1/pulls\`, and \`/tmp/review-output.md\` as examples.
`,
  });

  assert.deepEqual(messagesFor(await loadCatalog(root)), []);
});

test('preserves an in-tree symlinked auxiliary skill file', async (t) => {
  const root = await createFixture(t);
  const linkPath = path.join(
    root,
    'skills/universal/write-pr/references/linked-guide.md',
  );
  if (!await createTestSymlink(t, 'guide.md', linkPath)) {
    return;
  }

  const catalog = await loadCatalog(root);
  const writePr = catalog.skillVariants.universal.find(
    ({ name }) => name === 'write-pr',
  );
  const linkedGuide = writePr.files.find(
    ({ name }) => name === 'references/linked-guide.md',
  );

  assert.ok(linkedGuide);
  assert.equal(linkedGuide.contents.toString('utf8'), '# Guide\n');
});

test('rejects an out-of-tree symlinked auxiliary skill file', async (t) => {
  const root = await createFixture(t);
  const externalRoot = await mkdtemp(path.join(tmpdir(), 'agents-catalog-external-'));
  t.after(() => rm(externalRoot, { recursive: true, force: true }));
  const externalPath = path.join(externalRoot, 'secret.md');
  await writeFile(externalPath, '# External secret\n');
  const linkPath = path.join(
    root,
    'skills/universal/write-pr/references/escape.md',
  );
  if (!await createTestSymlink(t, externalPath, linkPath)) {
    return;
  }

  await assert.rejects(
    () => loadCatalog(root),
    /skills[/\\]universal[/\\]write-pr[/\\]references[/\\]escape\.md: resolved path escapes owning directory/,
  );
});

test('rejects an out-of-tree symlinked required catalog input', async (t) => {
  const root = await createFixture(t, {
    'skills/codex/review-pr/SKILL.md': null,
  });
  const externalRoot = await mkdtemp(path.join(tmpdir(), 'agents-catalog-external-'));
  t.after(() => rm(externalRoot, { recursive: true, force: true }));
  const externalPath = path.join(externalRoot, 'SKILL.md');
  await writeFile(externalPath, `---
name: review-pr
description: External required input.
---
`);
  const skillDirectory = path.join(root, 'skills/codex/review-pr');
  await mkdir(skillDirectory, { recursive: true });
  const linkPath = path.join(skillDirectory, 'SKILL.md');
  if (!await createTestSymlink(t, externalPath, linkPath)) {
    return;
  }

  await assert.rejects(
    () => loadCatalog(root),
    /skills[/\\]codex[/\\]review-pr[/\\]SKILL\.md: resolved path escapes owning directory/,
  );
});

test('rejects an out-of-tree symlinked model policy directory', async (t) => {
  const root = await createFixture(t);
  const externalRoot = await mkdtemp(path.join(tmpdir(), 'agents-catalog-external-'));
  t.after(() => rm(externalRoot, { recursive: true, force: true }));
  await writeFile(
    path.join(externalRoot, 'model-policy.json'),
    `${JSON.stringify(POLICY)}\n`,
  );
  const platformsPath = path.join(root, 'platforms');
  await rm(platformsPath, { recursive: true });
  if (!await createTestSymlink(t, externalRoot, platformsPath, 'dir')) {
    return;
  }

  await assert.rejects(
    () => loadModelPolicy(root),
    /platforms: resolved path escapes owning directory/,
  );
});

test('reports missing required native agent variants', async (t) => {
  const root = await createFixture(t, {
    'agents/builder/codex.toml': null,
  });

  const errors = messagesFor(await loadCatalog(root));
  assert.ok(errors.includes('builder: missing Codex agent variant'));
});

test('validation CLI prints the exact success output', async (t) => {
  const root = await createCompleteCliFixture(t);

  const { stdout, stderr } = await execFileAsync(
    process.execPath,
    ['scripts/validate-catalog.mjs'],
    { cwd: root },
  );

  assert.equal(stderr, '');
  assert.equal(
    stdout,
    'Catalog valid: 8 agents, 39 skills (39 universal, 0 Claude, 0 Codex)\n',
  );
});

test('README and focused documentation links resolve locally', async () => {
  const files = [
    'README.md',
    'docs/getting-started.md',
    'docs/compatibility.md',
    'docs/platforms/claude.md',
    'docs/platforms/codex.md',
    'docs/authoring.md',
    'docs/testing.md',
  ];
  const localLink = /\[[^\]]+]\(([^)]+)\)/g;

  const readme = await readFile(path.join(REPOSITORY_ROOT, 'README.md'), 'utf8');
  assert.ok(readme.split(/\r?\n/).length - 1 < 180);
  assert.match(readme, /node scripts\/install\.mjs claude/);
  assert.match(readme, /node scripts\/install\.mjs codex/);

  for (const relativeFile of files) {
    const sourcePath = path.join(REPOSITORY_ROOT, relativeFile);
    const contents = await readFile(sourcePath, 'utf8');
    for (const match of contents.matchAll(localLink)) {
      const target = match[1].trim().split('#', 1)[0];
      if (!target || /^[a-z][a-z\d+.-]*:/i.test(target) || target.startsWith('#')) {
        continue;
      }
      await assert.doesNotReject(
        () => stat(path.resolve(path.dirname(sourcePath), target)),
        `${relativeFile} links to missing target ${target}`,
      );
    }
  }
});
