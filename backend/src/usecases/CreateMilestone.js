import { createMilestone } from '../domain/Milestone.js';

// Caso de uso UC8 / US8: criar uma milestone no Roadmap.
export class CreateMilestone {
  constructor(milestoneRepository) {
    this.repo = milestoneRepository;
  }

  async execute(input) {
    const milestone = createMilestone(input); // lança ValidationError (US8 CA1)
    await this.repo.add(milestone);
    return milestone;
  }
}
