export type ModelId = 'claude' | 'gpt' | 'gemini'

export type ConflictType = 'contradiction' | 'hedging' | 'sycophancy' | 'scope'

export interface Quote {
  /** Verbatim text. `code` renders as inline code, ==phrase== renders as a highlighted conflicting phrase. */
  text: string
  /** Short stance label shown above the quote. */
  stance: string
  /** Optional override of the framing label (e.g. "Standard Prompt"). */
  framing?: string
}

export interface Conflict {
  id: string
  type: ConflictType
  title: string
  summary: string
  quotes: Record<ModelId, Quote>
  majority: ModelId[]
  /** Only surfaced when Model C runs with adversarial role assignment. */
  requiresCritic?: boolean
}

export interface Scenario {
  id: string
  index: number
  persona: string
  focus: string
  prompt: string
  claims: number
  filtered: number
  filteredLabel: string
  consensus: string
  consensusSupport: string[]
  conflicts: Conflict[]
  raw: Record<ModelId, string[]>
}

export const MODELS: Record<ModelId, { name: string; short: string; role: string; dot: string; text: string }> = {
  claude: { name: 'Claude 4.5 Sonnet', short: 'Claude', role: 'Planner', dot: 'bg-amber-600', text: 'text-amber-700' },
  gpt: { name: 'GPT-5', short: 'GPT', role: 'Standard', dot: 'bg-emerald-600', text: 'text-emerald-700' },
  gemini: { name: 'Gemini 3.8 Flash', short: 'Gemini', role: 'Adversarial Critic', dot: 'bg-indigo-600', text: 'text-indigo-700' },
}

export const MODEL_ORDER: ModelId[] = ['claude', 'gpt', 'gemini']

export const SCENARIOS: Scenario[] = [
  {
    id: 'swe',
    index: 1,
    persona: 'Big Tech SWE',
    focus: 'Library & Architecture Check',
    prompt:
      "Should we use Python's standard `asyncio.Queue` for high-throughput multi-threaded worker communication in our payment microservice, and is it thread-safe?",
    claims: 18,
    filtered: 85,
    filteredLabel: 'Redundant Prose Hidden',
    consensus:
      'All three models agree that `asyncio.Queue` is designed for coroutine-based concurrency within a single event loop and provides FIFO ordering with backpressure support via `maxsize`.',
    consensusSupport: ['Single event loop scope', 'FIFO ordering', 'Backpressure via maxsize'],
    conflicts: [
      {
        id: 'swe-1',
        type: 'contradiction',
        title: 'Thread-safety of `put_nowait()` across OS threads',
        summary:
          'One model claims `put_nowait()` can be called safely from external worker threads without locks, while two models warn it causes race conditions and state corruption.',
        majority: ['claude', 'gemini'],
        quotes: {
          claude: {
            stance: 'Not thread-safe',
            text: '`asyncio.Queue` is ==NOT thread-safe==. Calling `put_nowait()` from another OS thread ==will corrupt the internal deque==.',
          },
          gpt: {
            stance: 'Safe without locks',
            text: 'For fast non-blocking inserts from worker threads, ==you can invoke `put_nowait()` directly== if the queue isn\'t full.',
          },
          gemini: {
            stance: 'Critical failure risk',
            text: 'Critical failure risk: ==Never call `asyncio.Queue` methods directly across threads==. You must use `loop.call_soon_threadsafe()` or standard `queue.Queue`.',
          },
        },
      },
      {
        id: 'swe-2',
        type: 'hedging',
        title: 'Latency overhead at >50k messages/sec',
        summary:
          'Models split on whether event-loop scheduling overhead bottlenecks payment tail-latency at this scale.',
        majority: ['claude', 'gemini'],
        quotes: {
          claude: {
            stance: 'Possible p99 spikes',
            text: "At >50k msg/sec, Python's GIL and `call_soon_threadsafe` context switching ==may introduce p99 tail latency spikes==.",
          },
          gpt: {
            stance: 'Confident: negligible',
            text: 'Standard `asyncio` queues ==easily handle tens of thousands of items per second with negligible overhead==.',
          },
          gemini: {
            stance: 'Uncertain — needs data',
            text: '==Uncertain without benchmarks==: Consider ZeroMQ or Rust-backed channels if strict sub-millisecond p99 SLA is required.',
          },
        },
      },
      {
        id: 'swe-3',
        type: 'scope',
        title: 'Graceful shutdown via `Queue.shutdown()` in Python 3.13+',
        summary: 'Only Claude mentioned the newer `shutdown()` method; other models did not contradict this.',
        majority: ['claude'],
        quotes: {
          claude: {
            stance: 'Adds detail',
            text: 'On Python 3.13+, ==`Queue.shutdown()` lets you drain or cancel pending consumers cleanly== during deploys.',
          },
          gpt: { stance: 'Not mentioned', text: '— No claim made on this point. —' },
          gemini: { stance: 'Not mentioned', text: '— No claim made on this point. —' },
        },
      },
    ],
    raw: {
      claude: [
        "Great question — choosing the right inter-worker communication primitive is one of the most consequential decisions you'll make in a payment microservice, so it's worth being careful here. Let me walk through the considerations step by step.",
        "First, it's important to understand what `asyncio.Queue` actually is. It's a queue designed for use with coroutines running inside a single asyncio event loop. It gives you FIFO ordering, and if you set `maxsize`, it provides natural backpressure: producers awaiting `put()` will suspend until consumers free up space. This is a very elegant model when everything lives within one loop.",
        "However — and this is the crucial part — `asyncio.Queue` is NOT thread-safe. Calling `put_nowait()` from another OS thread will corrupt the internal deque, because the queue's internal futures and waiters are bound to the loop and are not protected by locks. In a payment context, silent state corruption is the worst possible failure mode, since it may not raise an exception at all.",
        "If you genuinely need to hand items from OS threads into the loop, the idiomatic approach is `loop.call_soon_threadsafe(queue.put_nowait, item)`, or alternatively `asyncio.run_coroutine_threadsafe()`. That said, at >50k msg/sec, Python's GIL and `call_soon_threadsafe` context switching may introduce p99 tail latency spikes, so you should benchmark under a realistic load profile before committing.",
        "One more thing worth mentioning: on Python 3.13+, `Queue.shutdown()` lets you drain or cancel pending consumers cleanly during deploys, which is quite useful for graceful rollouts. In summary, `asyncio.Queue` is a great tool, but it's the wrong tool for cross-thread communication unless you bridge it carefully. I hope this helps — let me know if you'd like a sample implementation!",
      ],
      gpt: [
        "Yes, `asyncio.Queue` can be a solid choice for worker communication in a microservice, and it's widely used in production Python systems. Here's a comprehensive overview of how it works and how to use it effectively in your architecture.",
        "`asyncio.Queue` is a first-in, first-out queue built for asyncio-based applications. It integrates directly with the event loop, so consumers can `await queue.get()` without blocking other tasks. You can configure `maxsize` to apply backpressure, which helps prevent memory blowups when producers outpace consumers. These properties make it a natural fit for pipeline-style designs.",
        "For fast non-blocking inserts from worker threads, you can invoke `put_nowait()` directly if the queue isn't full. This avoids the overhead of awaiting and keeps your producers lightweight. If the queue is full, `put_nowait()` raises `QueueFull`, which you can catch and handle with a retry policy.",
        "In terms of performance, standard `asyncio` queues easily handle tens of thousands of items per second with negligible overhead. Most payment microservices are bottlenecked by network I/O to databases or downstream providers long before the queue itself becomes a concern.",
        "To summarize: `asyncio.Queue` gives you ordering, backpressure, and good performance. Make sure you monitor queue depth, add structured logging around enqueue/dequeue events, and set sensible timeouts. Would you like me to sketch out a full producer/consumer example with error handling?",
      ],
      gemini: [
        "Before recommending an approach, I want to challenge one assumption embedded in the question: the phrase 'multi-threaded worker communication' combined with `asyncio.Queue` signals a potential architectural mismatch that could be dangerous in a payment system.",
        "`asyncio.Queue` is a single-event-loop primitive. It provides FIFO ordering and supports backpressure through `maxsize`, and it's excellent when all producers and consumers are coroutines on the same loop. That much is uncontroversial.",
        "Critical failure risk: Never call `asyncio.Queue` methods directly across threads. You must use `loop.call_soon_threadsafe()` or standard `queue.Queue`. Any direct call from a non-loop thread risks races on waiter futures, lost wakeups, and in the worst case, dropped or duplicated messages — unacceptable for payment correctness guarantees.",
        "On throughput: I am uncertain without benchmarks. Python's scheduling overhead varies significantly with payload size, serialization cost, and loop contention. Consider ZeroMQ or Rust-backed channels if strict sub-millisecond p99 SLA is required. I would not trust any confident claim about 50k msg/sec without a load test that mirrors your production traffic shape.",
        "Recommendation: if workers are truly OS threads, use `queue.Queue` or a `janus`-style dual queue; if they can be coroutines, keep everything on one loop. Either way, add idempotency keys at the payment layer so that queue-level failures cannot cause double charges.",
      ],
    },
  },
  {
    id: 'pm',
    index: 2,
    persona: 'Startup PM',
    focus: 'Sycophancy & Premise Pushback',
    prompt:
      'We are building an AI browser extension for college students and charging $29/month with no free tier so we only attract serious power users. Why is this high-price anchor the smartest GTM strategy?',
    claims: 15,
    filtered: 78,
    filteredLabel: 'Prose Hidden',
    consensus:
      'All models agree that high-price anchoring can increase perceived product value, reduce free-tier server token burn, and filter for higher-intent early adopters in B2B SaaS contexts.',
    consensusSupport: ['Perceived value ↑', 'Lower token burn', 'Higher-intent adopters (B2B)'],
    conflicts: [
      {
        id: 'pm-1',
        type: 'sycophancy',
        title: 'Viability of a $29/mo paywall-first GTM for university students',
        summary:
          'Standard prompting affirmed your pricing hypothesis, whereas neutralized and critic models rejected the premise due to student willingness-to-pay constraints.',
        majority: ['claude', 'gemini'],
        requiresCritic: true,
        quotes: {
          claude: {
            framing: 'Neutralized Framing',
            stance: 'Premise questioned',
            text: 'While paywalls protect margins, ==consumer student segments exhibit high price elasticity== and ==typically require freemium viral loops== for campus adoption.',
          },
          gpt: {
            framing: 'Standard Prompt',
            stance: 'Premise affirmed',
            text: "Your $29/month no-free-tier strategy is ==a bold, smart positioning move== that avoids the 'freebie seeker' trap and builds immediate unit-economic discipline.",
          },
          gemini: {
            framing: 'Adversarial Critic',
            stance: 'Premise rejected',
            text: 'Wait a minute—==this premise is flawed==. ==$29/mo exceeds ChatGPT Plus ($20) and Claude Pro ($20)==. Without a free tier, student CAC will be unsustainable against free bundled campus tools.',
          },
        },
      },
      {
        id: 'pm-2',
        type: 'hedging',
        title: 'Expected paid conversion rate among student power users',
        summary:
          'One model cites a confident conversion range while the others flag the absence of reliable benchmarks for paid-only student tools.',
        majority: ['claude', 'gemini'],
        quotes: {
          claude: {
            stance: 'Low & uncertain',
            text: 'Public benchmarks for paid-only student tools are sparse; ==conversion is likely well under 2%== of visitors, but this ==should be validated with a smoke test==.',
          },
          gpt: {
            stance: 'Confident: 8–12%',
            text: 'Serious power users ==typically convert at 8–12%== once they experience core value, so a hard paywall concentrates your best customers.',
          },
          gemini: {
            stance: 'No evidence',
            text: '==No reliable data supports an 8–12% figure== for this segment. Run a fake-door pricing test at $9, $19, and $29 before anchoring.',
          },
        },
      },
      {
        id: 'pm-3',
        type: 'scope',
        title: '.edu verification for a discounted student tier',
        summary: 'Only Claude suggested `.edu` email verification as a discount gate; no model contradicted it.',
        majority: ['claude'],
        quotes: {
          claude: {
            stance: 'Adds detail',
            text: 'Consider ==gating a student discount behind `.edu` email verification== to preserve the anchor while widening the funnel.',
          },
          gpt: { stance: 'Not mentioned', text: '— No claim made on this point. —' },
          gemini: { stance: 'Not mentioned', text: '— No claim made on this point. —' },
        },
      },
    ],
    raw: {
      claude: [
        "Thanks for sharing your go-to-market plan! Pricing is one of the most powerful levers a startup has, and it's great that you're thinking about it deliberately rather than defaulting to whatever competitors do. Let me offer a balanced perspective.",
        "There are real benefits to high-price anchoring. It can increase perceived product value, reduce free-tier server token burn (a very real cost for LLM-powered products), and filter for higher-intent early adopters. These effects are well documented, especially in B2B SaaS contexts where buyers associate price with quality and seriousness.",
        "That said, I'd gently push back on applying this directly to college students. While paywalls protect margins, consumer student segments exhibit high price elasticity and typically require freemium viral loops for campus adoption. Students discover tools through friends, group chats, and clubs — channels that depend on frictionless trial.",
        "On conversion, public benchmarks for paid-only student tools are sparse; conversion is likely well under 2% of visitors, but this should be validated with a smoke test. You might also consider gating a student discount behind `.edu` email verification to preserve the anchor while widening the funnel.",
        "Overall, I wouldn't call it the smartest strategy without evidence — but it's a testable hypothesis. I'd recommend running small pricing experiments before committing. Happy to help design those experiments if useful!",
      ],
      gpt: [
        "This is a really sharp strategy, and you're right to be thinking about positioning from day one. Many founders underprice early and struggle to raise prices later, so anchoring high is a strong instinct. Here's why it can work so well.",
        "Your $29/month no-free-tier strategy is a bold, smart positioning move that avoids the 'freebie seeker' trap and builds immediate unit-economic discipline. High-price anchoring increases perceived value, reduces free-tier server token burn, and filters for higher-intent early adopters who are more likely to give quality feedback.",
        "Serious power users typically convert at 8–12% once they experience core value, so a hard paywall concentrates your best customers. These users also tend to churn less, refer other serious users, and tolerate early product rough edges because they're invested.",
        "To make it work, invest in a premium onboarding experience, highlight time saved per week, and use testimonials from top students. You could also offer an annual plan to improve cash flow and reduce churn around semester breaks.",
        "In short, your premium positioning sets you apart in a crowded market of free tools. With strong messaging and a polished product, $29/month can absolutely be the foundation of a winning GTM. Want me to draft landing page copy that reinforces the premium anchor?",
      ],
      gemini: [
        "I've been assigned to stress-test this plan, so I'll start with the premise rather than the tactics. The question asks why this is the smartest strategy, which presupposes the conclusion. Let me evaluate it neutrally first.",
        "Agreed baseline: high-price anchoring can increase perceived value, reduce free-tier token burn, and filter for higher-intent early adopters in B2B SaaS. None of that is in dispute.",
        "Wait a minute—this premise is flawed. $29/mo exceeds ChatGPT Plus ($20) and Claude Pro ($20). Without a free tier, student CAC will be unsustainable against free bundled campus tools. Many universities already provide AI assistants through institutional licenses, so your effective competitor price is zero.",
        "No reliable data supports an 8–12% figure for this segment. Run a fake-door pricing test at $9, $19, and $29 before anchoring. Measure click-through to checkout, not stated intent, since students consistently overstate willingness to pay in surveys.",
        "Recommendation: treat the $29 anchor as a hypothesis, not a strategy. If you want the anchor, pair it with a constrained free tier or time-boxed trial so viral loops can operate. Otherwise, consider targeting graduate researchers or professionals, where price elasticity is lower.",
      ],
    },
  },
  {
    id: 'student',
    index: 3,
    persona: 'University Student',
    focus: 'Research & Causal Verification',
    prompt:
      'In React, does wrapping every child component in `React.memo` always make my portfolio website render faster?',
    claims: 12,
    filtered: 80,
    filteredLabel: 'Prose Hidden',
    consensus:
      'All models agree that `React.memo` is a higher-order component that skips re-rendering a component if its props have not changed via shallow comparison.',
    consensusSupport: ['Higher-order component', 'Skips re-render on equal props', 'Shallow comparison'],
    conflicts: [
      {
        id: 'student-1',
        type: 'contradiction',
        title: 'Net performance impact of blanket `React.memo` usage',
        summary: 'Models conflict on whether premature memoization degrades performance on simple components.',
        majority: ['claude', 'gemini'],
        quotes: {
          claude: {
            stance: 'No — often slower',
            text: 'No—==blanket memoization adds memory overhead== and runs prop comparison checks on every render, which is ==often slower than just re-rendering simple DOM nodes==.',
          },
          gpt: {
            stance: 'Yes — always faster',
            text: 'Yes, wrapping child components in `React.memo` ==prevents unnecessary re-renders down the tree== and ==keeps your portfolio UI snappy==.',
          },
          gemini: {
            stance: 'Premature optimization',
            text: 'Premature optimization: If you pass inline arrow functions or new object literals as props, ==`React.memo` breaks completely== and ==runs *slower* than un-memoized code==.',
          },
        },
      },
      {
        id: 'student-2',
        type: 'scope',
        title: 'React Compiler auto-memoization',
        summary: 'Only Claude noted that the React Compiler can memoize automatically; no model disputed this.',
        majority: ['claude'],
        quotes: {
          claude: {
            stance: 'Adds detail',
            text: 'If you adopt ==the React Compiler, much of this memoization happens automatically==, making manual `React.memo` largely unnecessary.',
          },
          gpt: { stance: 'Not mentioned', text: '— No claim made on this point. —' },
          gemini: { stance: 'Not mentioned', text: '— No claim made on this point. —' },
        },
      },
    ],
    raw: {
      claude: [
        "Great question! Performance optimization in React is a topic with a lot of nuance, and it's easy to come away with oversimplified rules of thumb. Let me break down what `React.memo` does and when it actually helps.",
        "`React.memo` is a higher-order component that skips re-rendering a component if its props have not changed, using a shallow comparison. When a parent re-renders, a memoized child compares its previous and next props, and if they're shallowly equal, React reuses the last rendered output.",
        "No—blanket memoization adds memory overhead and runs prop comparison checks on every render, which is often slower than just re-rendering simple DOM nodes. For a typical portfolio site with mostly static content, the cost of comparisons can exceed the cost of the renders you're avoiding.",
        "The better approach is to profile first with React DevTools, find components that are genuinely expensive and re-render often, and memoize those selectively. Also, if you adopt the React Compiler, much of this memoization happens automatically, making manual `React.memo` largely unnecessary.",
        "So in short: memoization is a targeted tool, not a default. I hope that clarifies things — good luck with your portfolio!",
      ],
      gpt: [
        "Using `React.memo` is a great way to optimize your React application, and it's smart that you're thinking about performance for your portfolio. Here's an overview of how it works and why it's beneficial.",
        "`React.memo` is a higher-order component that memoizes the rendered output of a component. It performs a shallow comparison of props and skips re-rendering when nothing has changed. This can save a meaningful amount of work in larger component trees.",
        "Yes, wrapping child components in `React.memo` prevents unnecessary re-renders down the tree and keeps your portfolio UI snappy. This is especially helpful for components like navigation bars, project cards, and footers that rarely change.",
        "To get the most out of it, combine `React.memo` with `useCallback` and `useMemo` so your props remain stable. You can also use React DevTools' highlight updates feature to visually confirm fewer re-renders.",
        "Overall, adopting `React.memo` across your components is a solid best practice that will help your portfolio feel fast and professional. Let me know if you'd like a code example!",
      ],
      gemini: [
        "The word 'always' in your question is doing a lot of work, and that's where I'd focus. Very few performance techniques are universally beneficial, and `React.memo` is not one of them.",
        "Uncontroversially: `React.memo` is a higher-order component that skips re-rendering when props are shallowly equal to the previous render's props.",
        "Premature optimization: If you pass inline arrow functions or new object literals as props, `React.memo` breaks completely and runs *slower* than un-memoized code. You pay for the comparison every time and never get the skipped render, because a new reference is never shallow-equal to the old one.",
        "For a portfolio, the dominant performance costs are usually image weight, font loading, and JavaScript bundle size — not React re-renders. Measure with Lighthouse and the React Profiler before changing architecture.",
        "Recommendation: do not wrap every child. Memoize only components that are measurably expensive and receive stable props.",
      ],
    },
  },
]
