import type { JSONContent } from '@tiptap/core';

export interface DocTemplate {
  id: string;
  label: string;
  title: string;
  content: JSONContent;
}

export const DEFAULT_WELCOME_DOC: DocTemplate = {
  id: 'welcome',
  label: 'Getting Started',
  title: 'Private Draft — Quick Guide',
  content: {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 1 },
        content: [{ type: 'text', text: 'Writing in Public Without Visual Exposure' }],
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Screen Shield is active right now. Every paragraph outside your active word renders using rotated per-session shuffled fonts so adjacent passengers or open-office bystanders cannot read your prose.',
          },
        ],
      },
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'How to Work Comfortably' }],
      },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', marks: [{ type: 'bold' }], text: 'Caret Focus Window: ' },
                  {
                    type: 'text',
                    text: 'Move your cursor or click any word to read and edit cleanly in place while the rest of the page stays shielded.',
                  },
                ],
              },
            ],
          },
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', marks: [{ type: 'bold' }], text: 'Hold Alt to Peek: ' },
                  {
                    type: 'text',
                    text: 'Hold the Alt (or Option) key anytime to reveal the full active sentence while proofreading, then release to re-shield.',
                  },
                ],
              },
            ],
          },
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', marks: [{ type: 'bold' }], text: 'Instant Toggle (Alt + P): ' },
                  {
                    type: 'text',
                    text: 'Switch Screen Shield on or off in a single frame without altering your document text or undo history.',
                  },
                ],
              },
            ],
          },
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', marks: [{ type: 'bold' }], text: 'Optional Vault Lock: ' },
                  {
                    type: 'text',
                    text: 'Set a passphrase to encrypt local IndexedDB storage at rest using AES-256-GCM and Argon2id inside a dedicated Web Worker.',
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Try typing here, switching between Scramble, Blind, Soft Blur, and Uniform Mask in the toolbar, or exporting an offline PDF.',
          },
        ],
      },
    ],
  },
};

export const DOC_TEMPLATES: DocTemplate[] = [
  {
    id: 'blank',
    label: 'Blank Document',
    title: 'Untitled Document',
    content: {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    },
  },
  {
    id: 'journal',
    label: 'Private Journal',
    title: `Journal Entry — ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Daily Reflection' }],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'What is on my mind right now:' }],
        },
        { type: 'paragraph' },
      ],
    },
  },
  {
    id: 'nda',
    label: 'NDA Client Memo',
    title: 'Confidential Client Memo',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Confidential Strategy Brief' }],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: '1. Scope & Key Risks' }],
        },
        { type: 'paragraph' },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: '2. Recommended Next Steps' }],
        },
        { type: 'paragraph' },
      ],
    },
  },
  {
    id: 'meeting',
    label: 'Meeting Notes',
    title: '1:1 & Review Notes',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Meeting Notes' }],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Agenda & Discussion' }],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Key update' }] }],
            },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Action Items' }],
        },
        { type: 'paragraph' },
      ],
    },
  },
];
