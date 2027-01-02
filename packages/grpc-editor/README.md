# `@mandor/grpc-editor`

El método de una llamada gRPC: el botón que lo dice, el menú con los métodos del contrato por servicio y de dónde sale el contrato (el servidor o una definición de `.proto` del workspace). Lo montan las dos apps: Request en un request gRPC, Realtime en un mensaje de una conexión gRPC. Cómo se lee el contrato es de cada app; entra como dato.

## Arquitectura

```mermaid
flowchart LR
  App["app: bloque, contrato y onChange"] --> Picker["GrpcMethodPicker"]
  Read["app: cómo se lee el contrato"] --> Hook["useGrpcContract"]
  Hook --> Store["grpc-contract-store: lo leído por lugar"]
  Hook --> Picker
  Picker --> Definitions["definiciones del workspace"]
```

`useGrpcContract` recibe el lugar al que pertenece lo leído y una función que lo pide. Una definición del workspace se lee al mirarla y otra vez cuando cambian; a un servidor solo se le pregunta cuando la persona lo pide. Quien cierra una pestaña suelta lo suyo con `releaseGrpcContracts`. Los tipos de método que una app no envía se declaran con el contexto `GrpcElsewhere`: la lista dice dónde se abren.

## Uso

```tsx
<GrpcElsewhere value={STAYS_OPEN}>
    <GrpcMethodPicker block={block} contract={contract} onChange={save} workspaceId={workspaceId} />
</GrpcElsewhere>
```
