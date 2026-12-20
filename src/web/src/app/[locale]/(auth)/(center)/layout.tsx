import { Card } from '@sundae/design-system/components/card';
import { Wordmark } from '@/components/Wordmark';
import { Link } from '@/libs/I18nNavigation';

export default function CenteredLayout(props: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Card className="w-full max-w-sm gap-6">
        <div className="border-b border-border pb-4">
          {/* The entrance redirect changes as soon as the visitor signs in. */}
          <Link href="/" prefetch={false} className="inline-flex min-h-11 max-w-full items-center">
            <Wordmark />
          </Link>
        </div>
        {props.children}
      </Card>
    </main>
  );
}
