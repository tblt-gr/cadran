import { defineConfig } from '@hey-api/openapi-ts';

export default defineConfig({
  input: '../../apps/api/openapi/openapi.yaml',
  output: 'src/generated',
  parser: {
    patch: {
      parameters: {
        // The contract keeps the header required. The SPA adds it to every request from one
        // client interceptor, so no generated call has to pass it.
        CsrfToken: (parameter) => {
          parameter.required = false;
        },
      },
    },
  },
});
