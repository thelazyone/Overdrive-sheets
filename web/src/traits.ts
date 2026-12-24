import { z } from 'zod';

export const traits = ['Trade', 'Military', 'Exploration', 'Science', 'Industry'] as const;

// Preserve trait choices in older workbench drafts, designs and decks.
export const traitSchema = z.preprocess(
  value => value === 'Diplomacy' ? 'Industry' : value,
  z.enum(traits),
);
