'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@sundae/design-system/components/table';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { ConnectedClient, McpClientActions } from '../../contracts';

export const ConnectedClientList = (props: {
  clients: ConnectedClient[];
  canRevoke: boolean;
  actions: McpClientActions;
}) => {
  const t = useTranslations('ConnectedClients');
  const format = useFormatter();
  const [error, setError] = useState<string | null>(null);

  const formatDate = (value: string | null) =>
    value === null
      ? t('never_used')
      : format.dateTime(new Date(value), { dateStyle: 'medium', timeZone: 'UTC' });

  return (
    <section>
      <h2 className="text-heading-2 text-heading">{t('heading')}</h2>
      <p className="mt-1 text-body-sm text-subtle-foreground">{t('description')}</p>
      {error && (
        <Alert variant="destructive" className="mt-3">
          {error}
        </Alert>
      )}
      {props.clients.length === 0 ? (
        <p className="mt-3 text-body-sm text-subtle-foreground">{t('empty')}</p>
      ) : (
        <Table className="mt-3">
          <TableHeader>
            <TableRow>
              <TableHead>{t('column_tool')}</TableHead>
              <TableHead>{t('column_member')}</TableHead>
              <TableHead>{t('column_connected')}</TableHead>
              <TableHead>{t('column_last_used')}</TableHead>
              {props.canRevoke && <TableHead />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {props.clients.map((client) => {
              const name = client.name ?? t('unnamed_tool');

              return (
                <TableRow key={`${client.clientId}:${client.userId}`}>
                  <TableCell>{name}</TableCell>
                  <TableCell>{client.userName || client.userEmail}</TableCell>
                  <TableCell>{formatDate(client.connectedAt)}</TableCell>
                  <TableCell>{formatDate(client.lastUsedAt)}</TableCell>
                  {props.canRevoke && (
                    <TableCell>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          setError(null);

                          try {
                            await props.actions.revoke({
                              clientId: client.clientId,
                              userId: client.userId,
                            });
                          } catch {
                            setError(t('generic_error'));
                          }
                        }}
                      >
                        {t('revoke_button')}
                        <span className="sr-only">
                          {t('revoke_label', { tool: name, member: client.userName })}
                        </span>
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </section>
  );
};
