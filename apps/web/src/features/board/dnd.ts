// Typed drag/drop payloads. Pragmatic DnD passes plain records around; these guards
// keep the rest of the code honest about what's inside them.
const CARD = Symbol("card");
const COLUMN = Symbol("column");

export type CardData = { [CARD]: true; jobId: string; stageId: string };
export type ColumnData = { [COLUMN]: true; stageId: string };

export const cardData = (jobId: string, stageId: string): CardData => ({ [CARD]: true, jobId, stageId });
export const columnData = (stageId: string): ColumnData => ({ [COLUMN]: true, stageId });

export const isCardData = (d: Record<string | symbol, unknown>): d is CardData => d[CARD] === true;
export const isColumnData = (d: Record<string | symbol, unknown>): d is ColumnData => d[COLUMN] === true;
