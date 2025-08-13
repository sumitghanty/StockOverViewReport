sap.ui.define([
    "sap/ui/core/mvc/Controller",
    'sap/ui/model/json/JSONModel',
    'sap/m/Label',
    'sap/ui/model/Filter',
    'sap/ui/model/FilterOperator',
    'sap/ui/comp/smartvariants/PersonalizableInfo',
    'sap/m/MessageBox',
    "sap/ui/export/library",
    "sap/ui/export/Spreadsheet",
    "sap/m/MessageToast",
    "sap/m/PDFViewer",
    "sap/m/Dialog",
    "sap/m/BusyIndicator",
    "sap/m/VBox",
    "sap/m/Text",
    "sap/ui/core/Fragment"
], (Controller, JSONModel, Label, Filter, FilterOperator, PersonalizableInfo, MessageBox, exportLibrary, Spreadsheet, MessageToast, CustModels, PDFViewer, Dialog, BusyIndicator, VBox, Text, Fragment) => {
    "use strict";

    return Controller.extend("com.crescent.app.sobomreport.controller.View1", {
        onInit() {
            this.fetchF4SOData();
        },
        
        onSearch: function () {

            var oView = this.getView();
            var sSONumber = oView.byId("idSalesOrderInput").getValue().trim();

            if (!sSONumber) {
                MessageToast.show("Please enter Sales Order Number");
                return;
            }
            // Call backend with dynamic SO number
            this.getDataFromBackend2(sSONumber);
        },

        fetchF4SOData: function () {
            var that = this;
            var oModel = this.getOwnerComponent().getModel();
            var allResults = [];

            function readData(skipToken) {
                var mParameters = {
                    success: function (oData) {
                        allResults = allResults.concat(oData.results);

                        if (oData.__next) {
                            var nextToken = decodeURIComponent(oData.__next.split("$skiptoken=")[1]);
                            readData(nextToken);
                        } else {
                            that.getView().setModel(new sap.ui.model.json.JSONModel({ results: allResults }), "F4Data");
                        }
                    },
                    error: function (oError) {
                        console.error("Error fetching data:", oError);
                    }
                };

                if (skipToken) {
                    mParameters.urlParameters = { "$skiptoken": skipToken };
                }

                oModel.read("/F4_SO", mParameters);
            }

            readData(); // start first call
        },

        onSalesOrderValueHelp: function () {
            var oView = this.getView();
            if (!oView.byId("idSalesOrderDialog")) {
                sap.ui.core.Fragment.load({
                    id: oView.getId(),
                    name: "com.crescent.app.sobomreport.Fragment.SalesOrder",
                    controller: this
                }).then(function (oDialog) {
                    oView.addDependent(oDialog);

                    oDialog.open();
                }.bind(this));
            } else {
                oView.byId("idSalesOrderDialog").open();
            }
        },

        onSearchSalesOrder: function (oEvent) {

            var sQuery = oEvent.getParameter("newValue"); // For liveChange
            var oList = this.byId("idSalesOrderList"); // Change to your Sales Order list ID
            if (!oList) {
                console.error("Sales Order list not found!");
                return;
            }

            var oBinding = oList.getBinding("items");
            if (!oBinding) {
                console.error("Binding for Sales Order list not found!");
                return;
            }

            var aFilters = [];
            if (sQuery && sQuery.trim().length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    "SO", // Change this to your actual Sales Order property
                    sap.ui.model.FilterOperator.Contains,
                    sQuery
                ));
            }

            // Apply the filter
            oBinding.filter(aFilters);
        },

        getDataFromBackend2: function (sSONumber) {
            var that = this;
            var oModel = this.getOwnerComponent().getModel(); // Your service model

            // Build dynamic path
            var sPath = "/BOMReport(P_SO='" + encodeURIComponent(sSONumber) + "')/Set";

            oModel.read(sPath, {
                success: function (oData) {
                    // Create a JSONModel for binding
                    var oJSONModel = new sap.ui.model.json.JSONModel();
                    oJSONModel.setData({ results: oData.results });

                    // Set to the view
                    that.getView().setModel(oJSONModel, "bomData");

                    // Now bind XML table rows to bomData>/results
                    // (This is automatic if already defined in XML view)
                },
                error: function (oError) {
                    console.error("Error fetching BOMReport:", oError);
                    MessageToast.show("Error fetching data. Check console for details.");
                }
            });
        },

        onCloseSalesOrderDialog: function () {
            this.byId("idSalesOrderDialog").close();
        },

        onSelectSalesOrder: function () {
            var oGlobalModel = this.getOwnerComponent().getModel();
            var oList = this.byId("idSalesOrderList");
            var aSelectedItems = oList.getSelectedItems();
            var aSelectedSO = [];
            var aSelectedSODesc = [];

            // Extract selected Sales Orders & Descriptions
            aSelectedItems.forEach(function (oItem) {
                aSelectedSO.push(oItem.getTitle());       // Sales Order Number
                aSelectedSODesc.push(oItem.getDescription()); // Sales Order Description
            });

            // Show selected values in the input field
            var sValue = aSelectedSO.join(", ");
            this.byId("idSalesOrderInput").setValue(sValue);

            // Save selected SO numbers to the global model
            oGlobalModel.setProperty("/selectedSalesOrders", aSelectedSO);

            // Clear search field
            var oSearchField = this.byId("idSalesOrderSearchField");
            if (oSearchField) {
                oSearchField.setValue("");
            }

            // Clear filters on the list
            var oBinding = oList.getBinding("items");
            if (oBinding) {
                oBinding.filter([]);
            }

            // Clear selection in the list
            oList.removeSelections(true);

            // Close the dialog
            this.byId("idSalesOrderDialog").close();
        },

        onExport: function () {
            var oTable = this.byId("soBOMTable");
            // replace with your table ID
            var aTableItems = oTable.getBinding("items").getContexts();

            // Prepare data from table
            var aData = aTableItems.map(function (oContext) {
                var obj = Object.assign({}, oContext.getObject());

                // Helper to format date as YYYYMMDD
                function formatDate(date) {
                    if (date instanceof Date && !isNaN(date)) {
                        var yyyy = date.getFullYear();
                        var mm = String(date.getMonth() + 1).padStart(2, "0");
                        var dd = String(date.getDate()).padStart(2, "0");
                        return yyyy + mm + dd;
                    }
                    return date; // return as is if not a valid date
                }

                // List all date fields to transform
                ["Del_Dt", "Our_Committed_Del_Date", "SO_Dt", "PR_Date"].forEach(function (field) {
                    obj[field] = formatDate(obj[field]);
                });

                return obj;
            });

            // Create spreadsheet
            var oSettings = {
                workbook: { columns: this.getExportColumns() }, // <-- get columns from method
                dataSource: aData,
                fileName: "BOM_Report.xlsx"
            };

            var oSheet = new sap.ui.export.Spreadsheet(oSettings);
            oSheet.build().finally(function () {
                oSheet.destroy();
            });
        },

        noWrapSpace: function (value) {
            if (!value) return "";
            return String(value).replace(/ /g, "\u00A0"); // Replace spaces with non-breaking spaces
        },

        noWrapDateYYYYMMDD: function (oValue) {
            if (!oValue) return "";
            try {
                let oDate = new Date(oValue);
                let year = oDate.getFullYear();
                let month = String(oDate.getMonth() + 1).padStart(2, "0");
                let day = String(oDate.getDate()).padStart(2, "0");
                return `${year}${month}${day}`;
            } catch (e) {
                return oValue;
            }
        },

        getExportColumns: function () {
            const formatDate = function (value) {
                if (!value) return "";
                const oDate = new Date(value);
                return oDate.getFullYear() +
                    String(oDate.getMonth() + 1).padStart(2, '0') +
                    String(oDate.getDate()).padStart(2, '0');
            };

            return [
                { label: "SO No", property: "SO_No" },
                { label: "SO Row Number", property: "SO_Row_Number" },
                {
                    label: "SO Date",
                    property: "SO_Dt",
                    template: {
                        content: function (rowData) {
                            return formatDate(rowData.SO_Dt);
                        }
                    }
                },
                {
                    label: "Delivery Date",
                    property: "Del_Dt",
                    template: {
                        content: function (rowData) {
                            return formatDate(rowData.Del_Dt);
                        }
                    }
                },
                { label: "Customer Code", property: "Customer_Code" },
                { label: "Plant", property: "Plant" },
                { label: "Material No", property: "Material_No" },
                { label: "Material Name", property: "Material_Name" },
                { label: "SO Open Qty", property: "SO_Open_Qty" },
                { label: "Order Quantity Unit", property: "OrderQuantityunit" },
                { label: "Profit Center Name", property: "Profit_Center_Name" },
                {
                    label: "Our Committed Delivery Date",
                    property: "Our_Committed_Del_Date",
                    template: {
                        content: function (rowData) {
                            return formatDate(rowData.Our_Committed_Del_Date);
                        }
                    }
                },
                { label: "Component Material Code", property: "Component_Material_Code" },
                { label: "Component Material Name", property: "Component_Material_Name" },
                { label: "Component Qty", property: "Component_Qty" },
                { label: "Component Material Group Name", property: "Component_Material_Group_Name" },
                { label: "Component Stock", property: "Component_Stock" },
                { label: "PR No", property: "PR_No" },
                {
                    label: "PR Date",
                    property: "PR_Date",
                    template: {
                        content: function (rowData) {
                            return formatDate(rowData.PR_Date);
                        }
                    }
                },
                { label: "PR Qty", property: "PR_Qty" },
                { label: "Open PO Qty", property: "Open_PO_Qty" },
                { label: "Open PR Qty", property: "Open_PR_Qty" },
                { label: "Pallet/PCD Box Size", property: "Pallet_PCD_Box_Size" },
                { label: "Bolt Size", property: "BOLT_SIZE" },
                { label: "Qty of Pallet/PCD Box", property: "Qty_of_Pallet_PCD_Box" },
                { label: "Std No of Pcs/Pack", property: "Std_No_of_Pcs_Pack" },
                { label: "Qty of Bolt", property: "Qty_of_Bolt" },
                { label: "Bolt Required", property: "BOLT_REQD" },
                { label: "Pallet Required", property: "PALLET_REQD" }
            ];
        },

        onClear: function () {
            this.getView().byId("idSalesOrderInput").setValue("");
            this.getView().byId("soBOMTable").unbindItems();
        }
    });
});