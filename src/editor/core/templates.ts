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
        content: [{ type: 'text', text: 'Welcome to silo-book' }],
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Everything you write here stays 100% on your device — no accounts, no cloud uploads, and no internet connection needed.',
          },
        ],
      },
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Quick Ways to Stay Private' }],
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
                  { type: 'text', marks: [{ type: 'bold' }], text: 'Hide Screen (Alt + P): ' },
                  {
                    type: 'text',
                    text: 'Scrambles text from people nearby while keeping the active word at your cursor clear. Hold Alt (or Option) anytime to peek a full sentence.',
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
                  { type: 'text', marks: [{ type: 'bold' }], text: 'Lock App with Password: ' },
                  {
                    type: 'text',
                    text: 'Protects saved notes on this device so nobody opening this browser later can read them without your password.',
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
                  { type: 'text', marks: [{ type: 'bold' }], text: 'Auto-Fix Spelling & Kannada Typing: ' },
                  {
                    type: 'text',
                    text: 'Automatically fixes common typos offline, or switch to Kannada (EN / ಕ) to type English letters like namaskara + Space for ಕನ್ನಡ.',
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
                  { type: 'text', marks: [{ type: 'bold' }], text: 'Download & Safe Backup: ' },
                  {
                    type: 'text',
                    text: 'Save Word (.docx), PDF, Markdown, or Text files directly to your device, or export a password-protected Safe Backup (.privdoc) of all your notes.',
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
            text: 'Start writing anywhere below, or click Hide Screen in the top right whenever you are working in a café, train, or classroom.',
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
    label: 'Confidential Memo',
    title: 'Confidential Strategy Brief',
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
          content: [{ type: 'text', text: '1. Scope & Key Notes' }],
        },
        { type: 'paragraph' },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: '2. Next Steps' }],
        },
        { type: 'paragraph' },
      ],
    },
  },
  {
    id: 'meeting',
    label: 'Meeting Notes',
    title: 'Meeting Notes',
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
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: false },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Follow-up task' }] }],
            },
          ],
        },
      ],
    },
  },
];
