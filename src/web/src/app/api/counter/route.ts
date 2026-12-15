import { createCounterRoute } from '@sundae/app-counter/api';
import { counterApp } from '@sundae/app-counter/definition';
import { NextResponse } from 'next/server';
import { appRuntime } from '@/libs/AppRuntime';
import { apps } from '@/libs/Apps';

const counterRoute = createCounterRoute(appRuntime);

export const PUT = async (request: Request) => {
  if (!apps.isEnabled(counterApp.id)) {
    return new NextResponse(null, { status: 404 });
  }

  return await counterRoute.PUT(request);
};
