# Luiz Gustavo Borges de Figueiredo

**Senior Software Engineer** | [LinkedIn](https://www.linkedin.com/in/gugabfigueiredo) | [GitHub](https://github.com/gugabfigueiredo)

Copenhagen, Denmark | gugabfigueiredo@gmail.com


## WORK EXPERIENCE

### Senior Software Engineer, Dreamdata.io - 09/2023 – Present – Copenhagen, Denmark
B2B revenue-attribution platform connecting and modeling customer-journey data across marketing and sales.

* Senior Engineer on the Sources & Destinations team, owning the integration platform that connects customers' marketing and sales tools across 20+ integrations spanning multiple projects for attribution and activation.

* Drove integration migrations and refactors through agentic workflows, authoring reusable, tested agent skills that codified the team's migration and validation process.

* Migrated and standardized integrations onto a shared Go framework, cutting per-connector boilerplate and easing onboarding of new sources.

* Built diagnostic and validation tooling — automating pre-flight checks, migration validation, and production issue triage — while improving automation and self-service customization for customers.

* Main stack: Golang, Python, Kubernetes, Temporal, BigQuery, PostgreSQL, GCP — with agentic coding (Claude, Gemini) as a daily engineering practice.

### Software Engineer, NewFire Global Partners - 02/2023 – 07/2023 – Rio de Janeiro, Brazil

* Delivered production-level support to a major client's internal development teams as part of the LATAM ProdSupport group.

* Ran onboarding sessions matching client teams' needs with available developers. Stack: Golang, MongoDB.

### Senior Software Developer, Bemobi Mobile Tech S.A. - 07/2019 – 01/2023 – Rio de Janeiro, Brazil

* Senior developer on the integration team, leading technical analysis and architectural design for the company's customer-acquisition channels.

* Designed and built an internal content-management system for the flagship app, streamlining campaign launches for the business team and easing developer maintenance. Stack: Golang, PostgreSQL, React.js, AWS.


## PROJECTS

### Local-First AI Coding Agent Stack — Personal Project
A self-hosted, multi-agent coding system running entirely on consumer hardware with no cloud dependencies — built and shipped through its own agent task board, to deepen the agentic engineering practice I apply day to day.

* Designed and built TypeScript bridges connecting a task board (Paperclip) to coding agents (Aider, Goose) and a local inference server — async subprocess management, a mutex serializing GPU access across agents, session persistence, retry logic, and structured JSON logging, covered by unit tests.

* Ran four interchangeable inference backends (llama.cpp/CUDA, vLLM, Ollama, Colibrì) behind one OpenAI-compatible interface with model auto-detection, and fit a 30B MoE model at 32K context into 6 GB of VRAM through Q4 KV-cache quantization and selective expert offloading.

* Built a benchmark harness — Aider Polyglot, SWE-bench Verified, and a context-recall suite — with a dashboard that flags regressions between model and inference-config changes; a separate token-budget audit cut per-task agent context by 35–45%.

* Built and published supporting agent tooling around this practice — including an agent-agnostic SemVer tagging skill (installable across Claude Code, Cursor, Aider, and Windsurf) and a DuckDB pipeline that benchmarks coding-agent throughput, cost, and skill adoption.

* Stack: TypeScript, Python, Bash, Docker/CUDA, llama.cpp, vLLM, Aider, Goose


## EDUCATION AND CERTIFICATES

### 2021 B.Tech. in Computational Systems, Universidade Estácio de Sá – UNESA


## TECHNICAL SKILLS

**Production**: Go, Python, SQL, JS, HTML, CSS, React.js

**Professional**: Docker, Kubernetes, PostgreSQL, MongoDB, BigQuery, Temporal, AWS, GCP, Terraform, CI/CD

**Agentic Engineering**: Claude Code, Agent Skills, MCP, multi-agent orchestration, local LLM inference

**Exploring**: Bitcoin, Nostr


## LANGUAGES
* English - Fluent
* Japanese - Basic
* Spanish - Basic
* Danish - Basic
* Portuguese - Native