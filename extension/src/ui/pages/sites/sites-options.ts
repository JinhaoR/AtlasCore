import type { AtlasControllerResponse, AtlasControllerView } from '@atlas/core';
import type { AdapterView } from '../../../adapter/firefox-adapter.js';
import type { CategoryOrderMode } from '../../presentation/category-order.js';
import type { DraftRepository } from '../../destinations/draft-storage.js';
import type { FeedbackTone } from '../../components/feedback.js';
import type { SitesPosition } from '../../app/navigation-state.js';
import type { PresentationSaveResult } from '../../presentation/presentation-storage.js';

export interface SitesCommandResponse { readonly result?: AtlasControllerResponse; readonly view?: AdapterView; readonly error?: string; readonly opened?: boolean }
export interface SitesOptions {
  vaultConflicts?(): readonly number[];
  initialDirectory?: unknown;
  directoryChanged?(): void;
  categoryOrder?(): readonly string[];
  categoryOrderMode?(): CategoryOrderMode;
  categoryIcon?(key: string, label: string): string;
  canChooseIcon?(): boolean;
  chooseIcon?(source: HTMLButtonElement, key: string): void;
  canMoveCategories?(): boolean;
  reorderCategory?(key: string, target: string, keys: readonly string[]): void | Promise<void>;
  initialView?: unknown;
  initialSelection?: unknown;
  viewChanged?(view: 'browse' | 'detail' | 'review', selection: string): void;
  siteMark?(hostname: string, existing?: HTMLElement): HTMLElement;
  controller(): AtlasControllerView | null | undefined; canEdit(): boolean; attempted?(): boolean;
  pins(): readonly string[]; pin(id: string, pinned: boolean, hosts: readonly string[]): PresentationSaveResult | Promise<PresentationSaveResult>;
  propose(command: object): Promise<SitesCommandResponse | undefined>; vault(): void; changed(): void;
  feedback(message: string, tone?: FeedbackTone): void;
  drafts?: Promise<DraftRepository>; newId?(): string;
  position?: SitesPosition; positionChanged?(position: SitesPosition): void;
  verify?(): Promise<AtlasControllerView | null>;
}

export interface SiteView {
  selection: string;
  detailVisible: boolean;
  reviewOpen: boolean;
  infoOnly: boolean;
  returnToReview: boolean;
}
