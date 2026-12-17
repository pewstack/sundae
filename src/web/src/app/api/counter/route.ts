import { createCounterRoute } from '@sundae/app-counter/api';
import { counterApp } from '@sundae/app-counter/definition';
import { NextResponse } from 'next/server';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';

const counterRoute = createCounterRoute(appRuntime);

export const PUT = async (request: Request) => {
  if (!appCatalog.offers(counterApp.id)) {
    return new NextResponse(null, { status: 404 });
  }

  return await counterRoute.PUT(request);
};
