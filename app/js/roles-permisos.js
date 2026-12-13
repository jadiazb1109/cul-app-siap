import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, finalizarCargaInicial, iniciarCargaInicial } from "./devextreme-config.js";

export function createRolesPermisosAction(rolesGrid, actions, notifications, onAssigned) {
  let button;
  let popup;
  let permisosGrid;
  let roleId;
  let loading = false;

  function updateSelection() {
    button.option("disabled", loading || rolesGrid.getSelectedRowKeys().length !== 1);
  }

  async function savePermissions() {
    popup.option("disabled", true);
    try {
      await apiRequest("/admin/roles/" + roleId + "/permisos/asignar", {
        method: "POST",
        body: JSON.stringify({ permiso_ids: permisosGrid.getSelectedRowKeys() }),
      });
      notifications.success("Permisos asignados al rol");
      onAssigned(roleId);
    } catch (error) {
      notifications.report(error);
    } finally {
      popup.option("disabled", false);
    }
  }

  async function showPermissions() {
    const selectedRoleId = rolesGrid.getSelectedRowKeys()[0];
    if (selectedRoleId === undefined || loading) return;

    loading = true;
    updateSelection();
    iniciarCargaInicial();
    try {
      const [permisos, asignados] = await Promise.all([
        apiRequest("/admin/permisos-activos"),
        apiRequest("/admin/roles/" + selectedRoleId + "/permisos"),
      ]);
      const assignedIds = new Set(asignados.map(permiso => permiso.id));
      const selectedKeys = permisos.filter(permiso => assignedIds.has(permiso.id)).map(permiso => permiso.id);

      if (!popup) {
        popup = $("<div>").appendTo("body").dxPopup({
          ...DEVEXTREME_CONFIG.gridPopup,
          title: "Asignar permisos",
          width: 750,
          maxWidth: "95vw",
          height: "80vh",
          maxHeight: 650,
          dragEnabled: false,
          deferRendering: false,
          wrapperAttr: { class: "grid-detail-popup" },
          onShown: () => permisosGrid.updateDimensions(),
          contentTemplate: function (content) {
            permisosGrid = $("<div>").appendTo(content).dxDataGrid({
              ...DEVEXTREME_CONFIG.dataGrid,
              ...DEVEXTREME_CONFIG.dataGridList,
              height: "100%",
              keyExpr: "id",
              selection: { mode: "multiple", showCheckBoxesMode: "always", selectAllMode: "allPages" },
              searchPanel: { visible: true, placeholder: "Buscar permiso..." },
              toolbar: { items: ["groupPanel", "searchPanel"] },
              columns: [
                { dataField: "pagina.titulo", caption: "Página" },
                { dataField: "codigo", caption: "Código" },
                { dataField: "descripcion", caption: "Descripción" },
              ],
            }).dxDataGrid("instance");
          },
          toolbarItems: [
            { widget: "dxButton", toolbar: "bottom", location: "after", options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cancelar", onClick: () => popup.hide() } },
            { widget: "dxButton", toolbar: "bottom", location: "after", options: { ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Guardar", onClick: savePermissions } },
          ],
        }).dxPopup("instance");
      }

      roleId = selectedRoleId;
      permisosGrid.clearFilter();
      permisosGrid.pageIndex(0);
      permisosGrid.option("dataSource", permisos);
      await permisosGrid.getDataSource().load();
      await permisosGrid.selectRows(selectedKeys, false);
      await popup.show();
    } catch (error) {
      notifications.report(error);
    } finally {
      finalizarCargaInicial();
      loading = false;
      updateSelection();
    }
  }

  button = addGridAction(actions, "key", "Asignar permisos", showPermissions, true);
  return { updateSelection };
}
