import type { Meta, StoryObj } from '@storybook/react-vite';
import { FormField, formSurface } from '../../forms/src/index.ts';
import { FocusPage } from './focus-page.tsx';

const meta = {
  title: 'Layout/FocusPage',
  component: FocusPage,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Supported. A standalone centered page for sign-in, onboarding, or short isolated forms. It supplies a main landmark and a centered narrow column without application navigation, accepting closed `form`, `reading`, or `detail` surfaces.',
      },
    },
  },
} satisfies Meta<typeof FocusPage>;

export default meta;
type Story = StoryObj<typeof FocusPage>;

const signInSurface = formSurface({
  initialValue: { email: '' },
  submitLabel: 'Continue',
  onSubmit: async () => ({ status: 'ok' }),
  children: (
    <FormField.Text
      name="email"
      label="Work email"
      type="email"
      placeholder="name@example.com"
      hint="Sign in to pick up where you left off."
      required
    />
  ),
});

export const Recommended: Story = {
  render: () => <FocusPage title="Welcome back." body={{ kind: 'single', surface: signInSurface }} />,
};

export const Narrow: Story = { ...Recommended, globals: { viewport: { value: 'narrow', isRotated: false } } };
