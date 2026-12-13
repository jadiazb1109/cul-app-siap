import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, finalizarCargaInicial, iniciarCargaInicial } from "./devextreme-config.js";

export function createUsuariosRolesAction(usuariosGrid, actions, notifications, onAssigned) {
  let button;
  let popup;
  let rolesGrid;
  let userId;
  let loading = false;
  let saving = false;

  function updateSelection() {
    button.option("disabled", loading || usuariosGrid.getSelectedRowKeys().length !== 1);
  }

  async function saveRoles() {
    if (saving) return;
    saving = true;
    popup.option("disabled", true);
    try {
      await apiRequest("/admin/usuarios/" + userId + "/roles/asignar", {
        method: "POST",
        body: JSON.stringify({ rol_ids: rolesGrid.getSelectedRowKeys() }),
      });
      notifications.success("Roles asignados al usuario");
      onAssigned(userId);
    } catch (error) {
      notifications.report(error);
    } finally {
      saving = false;
      popup.option("disabled", false);
    }
  }

  async function showRoles() {
    const selectedUserId = usuariosGrid.getSelectedRowKeys()[0];
    if (selectedUserId === undefined || loading) return;

    loading = true;
    updateSelection();
    iniciarCargaInicial();
    try {
      const [activos, asignados] = await Promise.all([
        apiRequest("/admin/roles-activos"),
        apiRequest("/admin/usuarios/" + selectedUserId + "/roles"),
      ]);
      const assignedIds = new Set(asignados.map(rol => rol.id));
      const selectedKeys = activos.filter(rol => assignedIds.has(rol.id)).map(rol => rol.id);

      if (!popup) {
        popup = $("<div>").appendTo("body").dxPopup({
          ...DEVEXTREME_CONFIG.gridPopup,
          title: "Asignar roles",
          width: 750,
          maxWidth: "95vw",
          height: "80vh",
          maxHeight: 650,
          dragEnabled: false,
          deferRendering: false,
          wrapperAttr: { class: "grid-detail-popup" },
          onShown: () => rolesGrid.updateDimensions(),
          contentTemplate: function (content) {
            rolesGrid = $("<div>").appendTo(content).dxDataGrid({
              ...DEVEXTREME_CONFIG.dataGrid,
              ...DEVEXTREME_CONFIG.dataGridList,
              height: "100%",
              keyExpr: "id",
              selection: { mode: "multiple", showCheckBoxesMode: "always", selectAllMode: "allPages" },
              searchPanel: { visible: true, placeholder: "Buscar rol..." },
              toolbar: { items: ["groupPanel", "searchPanel"] },
              columns: [
                { dataField: "descripcion", caption: "Descripción" },
              ],
            }).dxDataGrid("instance");
          },
          toolbarItems: [
            { widget: "dxButton", toolbar: "bottom", location: "after", options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cancelar", onClick: () => popup.hide() } },
            { widget: "dxButton", toolbar: "bottom", location: "after", options: { ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Guardar", onClick: saveRoles } },
          ],
        }).dxPopup("instance");
      }

      userId = selectedUserId;
      rolesGrid.clearFilter();
      rolesGrid.pageIndex(0);
      rolesGrid.option("dataSource", activos);
      await rolesGrid.getDataSource().load();
      await rolesGrid.selectRows(selectedKeys, false);
      await popup.show();
    } catch (error) {
      notifications.report(error);
    } finally {
      finalizarCargaInicial();
      loading = false;
      updateSelection();
    }
  }

  button = addGridAction(actions, "group", "Asignar roles", showRoles, true);
  return { updateSelection };
}
