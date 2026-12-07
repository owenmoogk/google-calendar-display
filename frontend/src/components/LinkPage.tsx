import {
  Alert,
  Anchor,
  Button,
  Container,
  Loader,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { normalizePairCode } from '@gcal/shared';
import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { FcGoogle } from 'react-icons/fc';
import { Link, useSearchParams } from 'react-router-dom';

import { approvePairing, loginUrl } from '@api/auth';
import { errorMessage } from '@api/client';
import { ABOUT_URL, PRIVACY_URL } from '@global/config';
import { useSession } from '@global/session';

/**
 * Opened on a phone (from the display's QR code or by hand) to link a
 * display to your Google account.
 */
export function LinkPage() {
  const [params] = useSearchParams();
  const { session, me, logout } = useSession();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await approvePairing(normalizePairCode(code));
      setDone(true);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  let body;
  if (session.status === 'loading') {
    body = <Loader mx="auto" />;
  } else if (session.status === 'offline') {
    body = (
      <Alert color="red">
        The calendar server can’t be reached right now. Try again in a minute.
      </Alert>
    );
  } else if (!me) {
    body = (
      <>
        <Text>
          Sign in with the Google account whose calendars the display should
          show. You’ll come back here to confirm the code.
        </Text>
        <Button
          component="a"
          href={loginUrl()}
          size="md"
          variant="default"
          leftSection={<FcGoogle size="1.3em" />}
        >
          Sign in with Google
        </Button>
      </>
    );
  } else if (done) {
    body = (
      <>
        <Alert color="green" title="Display linked">
          It will show your calendars in a few seconds.
        </Alert>
        <Button variant="default" onClick={() => setDone(false)}>
          Link another display
        </Button>
      </>
    );
  } else {
    body = (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Stack>
          <Text>
            Enter the code shown on the display. It will show the calendars of{' '}
            <b>{me.email}</b>.
          </Text>
          <TextInput
            label="Code"
            placeholder="K7Q-4MD"
            value={code}
            onChange={(event) => setCode(event.currentTarget.value)}
            size="lg"
            autoCapitalize="characters"
            autoComplete="off"
            styles={{ input: { letterSpacing: '0.2em', fontWeight: 600 } }}
            error={error}
          />
          <Button
            type="submit"
            size="md"
            loading={saving}
            disabled={normalizePairCode(code).length < 6}
          >
            Link display
          </Button>
          <Text size="sm" c="dimmed">
            Not you?{' '}
            <Anchor
              component="button"
              type="button"
              onClick={() => void logout()}
            >
              Sign out
            </Anchor>
          </Text>
        </Stack>
      </form>
    );
  }

  return (
    <Container size="sm" py="xl">
      <Helmet>
        <title>Link a display · Calendar Display</title>
      </Helmet>
      <Title order={2}>Link a display</Title>
      <Paper>
        <Stack>{body}</Stack>
      </Paper>
      <Text size="sm" c="dimmed" mt="md">
        <Link to="/">Open the calendar on this device</Link> �{' '}
        <Anchor href={ABOUT_URL}>About</Anchor> �{' '}
        <Anchor href={PRIVACY_URL}>Privacy Policy</Anchor>
      </Text>
    </Container>
  );
}
