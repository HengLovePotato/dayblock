# Dayblock documentation

The docs follow the [Diátaxis](https://diataxis.fr/) framework: pick the kind of help you need.

| Kind            | Document                                       | Read it when you want to…                                 |
| --------------- | ---------------------------------------------- | --------------------------------------------------------- |
| **Tutorial**    | [TUTORIAL.md](TUTORIAL.md)                     | Plan your first day with Dayblock, step by step           |
| **How-to**      | [HOW-TO.md](HOW-TO.md)                         | Run, test, change the schema, update the API docs, deploy |
| **Reference**   | [API.md](API.md), [openapi.yaml](openapi.yaml) | Look up an endpoint, field or error code                  |
| **Reference**   | [DATABASE.md](DATABASE.md)                     | Check tables, constraints, indexes and migrations         |
| **Explanation** | [ARCHITECTURE.md](ARCHITECTURE.md)             | Understand the design, the planner and the reflow         |
| **Explanation** | [adr/](adr/README.md)                          | See why key decisions were made                           |

## Diagrams

Mermaid sources live in [diagrams/](diagrams/) with SVG renders next to them; GitHub renders the
` ```mermaid ` blocks embedded in the documents directly.

| Diagram                | Source                                              | Render                                              |
| ---------------------- | --------------------------------------------------- | --------------------------------------------------- |
| Entity-relationship    | [erd.mmd](diagrams/erd.mmd)                         | [erd.svg](diagrams/erd.svg)                         |
| Data flow, level 0     | [dfd-level0.mmd](diagrams/dfd-level0.mmd)           | [dfd-level0.svg](diagrams/dfd-level0.svg)           |
| Data flow, level 1     | [dfd-level1.mmd](diagrams/dfd-level1.mmd)           | [dfd-level1.svg](diagrams/dfd-level1.svg)           |
| C4 context             | [c4-context.mmd](diagrams/c4-context.mmd)           | [c4-context.svg](diagrams/c4-context.svg)           |
| C4 containers          | [c4-container.mmd](diagrams/c4-container.mmd)       | [c4-container.svg](diagrams/c4-container.svg)       |
| C4 API components      | [c4-component.mmd](diagrams/c4-component.mmd)       | [c4-component.svg](diagrams/c4-component.svg)       |
| Sequence: sign in      | [sequence-auth.mmd](diagrams/sequence-auth.mmd)     | [sequence-auth.svg](diagrams/sequence-auth.svg)     |
| Sequence: Plan my day  | [sequence-plan.mmd](diagrams/sequence-plan.mmd)     | [sequence-plan.svg](diagrams/sequence-plan.svg)     |
| Sequence: Running late | [sequence-reflow.mmd](diagrams/sequence-reflow.mmd) | [sequence-reflow.svg](diagrams/sequence-reflow.svg) |
| State: block lifecycle | [state-block.mmd](diagrams/state-block.mmd)         | [state-block.svg](diagrams/state-block.svg)         |
| Deployment             | [deployment.mmd](diagrams/deployment.mmd)           | [deployment.svg](diagrams/deployment.svg)           |

To re-render after editing a source (Mermaid CLI installed outside the repo):

```bash
npx -p @mermaid-js/mermaid-cli mmdc -i docs/diagrams/erd.mmd -o docs/diagrams/erd.svg -b white -t neutral
```
