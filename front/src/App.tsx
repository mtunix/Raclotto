import './App.css';
import './antd.css';
import {Outlet, useLocation} from "react-router";
import {Row, Col, Layout} from "antd";
import { BrandLogo } from "./shared/BrandLogo/BrandLogo";
import {useUpdateWithNextPage} from "./shared/update/update";
import {XpNotification} from "./shared/XpNotification/XpNotification";

const {Content} = Layout;

export function App() {
    const location = useLocation();
    useUpdateWithNextPage();
    // The pages outside a session carry the logo; inside one the app bar does.
    const showLogo = ['/login', '/register', '/'].includes(location.pathname) || location.pathname.startsWith('/join/');

    return (
        <Layout className="app-layout">
            <Content className="app-content">
                {showLogo && (
                    <Row justify="center" className="app-logo">
                        <Col span={24} className="text-center">
                            <BrandLogo width={220} alt=""/>
                        </Col>
                    </Row>
                )}
                <Row justify="center">
                    <Col span={24}>
                        <Outlet/>
                    </Col>
                </Row>
                <XpNotification />
            </Content>
        </Layout>
    );
}

export default App