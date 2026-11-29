# ACROMA — Etapa 2: fuente única de proyectos

## Decisión de arquitectura

`hub_projects` es el registro canónico de todos los proyectos. `hub_project_publications` contiene exclusivamente la ficha y los campos que pueden exponerse en la web. Los datos públicos se sirven desde la publicación, sin conceder lectura anónima directa a `hub_projects`.

## Qué cambia

- Los proyectos del CMS anterior se importan a `hub_projects` conservando su UUID original en `legacy_project_id`.
- Las fichas públicas se copian a `hub_project_publications` y las galerías a `hub_project_publication_images`.
- Los proyectos importados entran en estado interno `review` y `migration_needs_review = true`, porque el antiguo estado `published` solo indicaba visibilidad web y no acredita la etapa real de obra.
- Las fichas importadas mantienen su visibilidad pública original. El recorrido 360° queda deshabilitado por defecto y debe habilitarse expresamente en la ficha del proyecto.
- Las tablas antiguas `projects` y `project_images` se conservan intactas como archivo. La aplicación deja de consultarlas y editarlas.
- Los proyectos de portafolio pueden existir sin cliente CRM; por eso `hub_projects.client_id` pasa a ser nullable. Los proyectos vinculados a clientes conservan su relación.

## Requisitos previos

1. Backup completo de Supabase (base de datos y Storage).
2. Haber aplicado los scripts base del Business Hub y `unified_project_publications.sql`.
3. Haber aplicado `20261128000000_harden_360_rls.sql`.
4. Revisar el SQL completo en un entorno de staging antes de producción.

## Aplicación

Ejecutar `supabase/migrations/20261129000000_unify_project_source.sql` en Supabase SQL Editor. La migración es transaccional y no elimina registros del CMS anterior. Si falla, PostgreSQL revierte la transacción.

## Verificación posterior

```sql
-- Cada fila CMS debe tener un proyecto canónico.
select
  (select count(*) from public.projects) as legacy_projects,
  (select count(*) from public.hub_projects where legacy_project_id is not null) as imported_projects;

-- Cada proyecto CMS debe tener una publicación enlazada.
select count(*) as missing_publications
from public.projects p
left join public.hub_projects h on h.legacy_project_id = p.id
left join public.hub_project_publications pub on pub.project_id = h.id
where pub.id is null;

-- Cada imagen histórica debe haberse copiado.
select
  (select count(*) from public.project_images) as legacy_images,
  (select count(*) from public.hub_project_publication_images where legacy_image_id is not null) as imported_images;

-- Proyectos importados que requieren clasificación interna.
select id, title, legacy_source_status, status
from public.hub_projects
where migration_needs_review = true
order by created_at;
```

Los conteos de importación deben coincidir y `missing_publications` debe ser cero. Los registros históricos permanecen en `projects`/`project_images`; no borrarlos hasta completar pruebas de la web, Business Hub y recorridos.

## Despliegue

1. Aplicar y verificar primero la migración en Supabase.
2. Ejecutar CI y confirmar `npm run build`.
3. Integrar la rama de Etapa 2 en `main`.
4. Desplegar en Cloudflare Pages con raíz `acroma-arquitectos/acroma-arquitectos`, Node 22, build `npm run build` y salida `dist`.
5. Verificar portafolio, fichas, galerías, filtros y permisos de recorridos 360° en producción.

## Límites de esta entrega

No se ejecuta la migración contra la base real ni se borran tablas históricas. No se modifica CRM, cotizaciones, finanzas ni catálogo de servicios en esta etapa. Esas unificaciones necesitan revisar sus relaciones reales y requieren migraciones separadas.
