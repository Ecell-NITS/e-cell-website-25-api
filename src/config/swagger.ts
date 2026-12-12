// for returning the spec object for the docs based on the comments in the app.ts
import swaggerJsdoc from 'swagger-jsdoc';
import { env } from './env';

export const swaggerSpec = swaggerJsdoc({
  // .ts for the dev server, .js for the built app in dist
  apis: ['./src/routes/**/*.ts', './dist/src/routes/**/*.js'],
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'E-Cell NIT Silchar API',
      version: '1.0.0',
      description: 'Backend API for the E-Cell NIT Silchar website.',
    },
    servers: [{ url: env.BACKEND_URL }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    tags: [
      { name: 'Auth' },
      { name: 'Admin' },
      { name: 'Blog' },
      { name: 'Comment' },
      { name: 'Newsletter' },
      { name: 'Query' },
      { name: 'Upload' },
      { name: 'Recruitment' },
      { name: 'Events' },
    ],
  },
});
